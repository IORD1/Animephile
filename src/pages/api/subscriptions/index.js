import { getUsers, getSubscriptions, getAnimes } from '@/lib/db/collections';
import { isAdminEmail, newUserFields } from '@/lib/user-defaults';
import { ensureAnimeCached } from '@/lib/anime-store';
import { cleanString, readUid, parseId, noStore } from '@/lib/api-utils';

async function upsertUser(firebaseUid, email) {
  const users = await getUsers();
  const now = new Date();
  return users.findOneAndUpdate(
    { firebaseUid },
    {
      $set: {
        email,
        updatedAt: now,
        lastLoginAt: now,
        isAdmin: isAdminEmail(email),
      },
      $setOnInsert: {
        firebaseUid,
        displayName: null,
        photoURL: null,
        ...newUserFields(now),
      },
    },
    { upsert: true, returnDocument: 'after' },
  );
}

async function handleList(req, res) {
  const firebaseUid = readUid(req.query.firebaseUid);
  if (!firebaseUid) {
    return res.status(400).json({ message: 'firebaseUid query param required' });
  }

  const users = await getUsers();
  const user = await users.findOne({ firebaseUid }, { projection: { _id: 1 } });
  if (!user) {
    return res.status(200).json({ subscriptions: [] });
  }

  const subscriptions = await getSubscriptions();
  const subs = await subscriptions.find({ userId: user._id }).sort({ createdAt: -1 }).toArray();

  // Attach each followed anime, minus the bulky upstream payload.
  const animeById = new Map();
  if (subs.length > 0) {
    const animes = await getAnimes();
    const docs = await animes
      .find(
        { malId: { $in: [...new Set(subs.map((s) => s.malId))] } },
        { projection: { rawJikan: 0, refreshAttemptAt: 0 } },
      )
      .toArray();
    for (const doc of docs) animeById.set(doc.malId, doc);
  }

  return res.status(200).json({
    subscriptions: subs.map((s) => ({ ...s, anime: animeById.get(s.malId) || null })),
  });
}

async function handleCreate(req, res) {
  const body = req.body || {};
  const firebaseUid = readUid(body.firebaseUid);
  const email = cleanString(body.email, 320);
  const malId = parseId(typeof body.malId === 'number' ? body.malId : String(body.malId ?? ''));
  const animeTitle = cleanString(body.animeTitle, 500);

  if (!firebaseUid || !email || !malId || !animeTitle) {
    return res
      .status(400)
      .json({ message: 'firebaseUid, email, malId, animeTitle are required' });
  }

  const user = await upsertUser(firebaseUid, email);
  const subscriptions = await getSubscriptions();

  let added = false;
  let alreadySubscribed = false;

  try {
    await subscriptions.insertOne({
      userId: user._id,
      malId,
      animeTitle,
      createdAt: new Date(),
      lastNotifiedEpisodeKey: null,
      lastNotifiedAt: null,
    });
    added = true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
    alreadySubscribed = true;
  }

  // The catalog entry comes from our own Jikan data, never from the request
  // body: anything a client sends here would be shown to every other visitor.
  try {
    await ensureAnimeCached(malId);
  } catch (err) {
    console.error(`could not cache anime ${malId} for a new follow:`, err.message);
  }

  return res.status(200).json({ added, alreadySubscribed });
}

export default async function handler(req, res) {
  noStore(res);

  if (req.method === 'GET') {
    try {
      return await handleList(req, res);
    } catch (err) {
      console.error('subscriptions list failed:', err);
      return res.status(500).json({ message: 'Failed to list subscriptions' });
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    return await handleCreate(req, res);
  } catch (err) {
    console.error('subscription failed:', err);
    return res.status(500).json({ message: 'Failed to create subscription' });
  }
}
