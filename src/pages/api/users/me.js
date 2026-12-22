import { getUsers } from '@/lib/db/collections';
import { DEFAULT_PREFERENCES, isAdminEmail, newUserFields } from '@/lib/user-defaults';
import { cleanString, readUid, noStore } from '@/lib/api-utils';

const VALID_DIGEST_FREQUENCIES = ['per-episode', 'daily', 'weekly'];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const MAX_TIMEZONE_LENGTH = 64;

function displayNameOf(value) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null;
}

async function handleUpsert(req, res) {
  const body = req.body || {};
  const firebaseUid = readUid(body.firebaseUid);
  const email = cleanString(body.email, 320);
  if (!firebaseUid || !email) {
    return res.status(400).json({ message: 'firebaseUid and email are required' });
  }

  const users = await getUsers();
  const now = new Date();
  const update = {
    $set: {
      email,
      displayName: displayNameOf(body.displayName),
      photoURL: cleanString(body.photoURL, 2000),
      isAdmin: isAdminEmail(email),
      updatedAt: now,
      lastLoginAt: now,
    },
    $setOnInsert: { firebaseUid, ...newUserFields(now) },
  };
  const options = { upsert: true, returnDocument: 'after' };

  let user;
  try {
    user = await users.findOneAndUpdate({ firebaseUid }, update, options);
  } catch (err) {
    if (err?.code !== 11000) throw err;
    if (err.keyPattern?.email) {
      return res.status(409).json({ message: 'This email is already linked to another account' });
    }
    // Two first sign-ins raced on the unique firebaseUid index.
    user = await users.findOneAndUpdate({ firebaseUid }, update, options);
  }

  // Backfill preference fields for users created before they existed.
  const backfill = {};
  if (user.preferences?.notifyFinales === undefined) {
    backfill['preferences.notifyFinales'] = DEFAULT_PREFERENCES.notifyFinales;
  }
  if (user.preferences?.quietHours === undefined) {
    backfill['preferences.quietHours'] = DEFAULT_PREFERENCES.quietHours;
  }
  if (Object.keys(backfill).length > 0) {
    user = await users.findOneAndUpdate({ firebaseUid }, { $set: backfill }, { returnDocument: 'after' });
  }

  return res.status(200).json({ user });
}

async function handleGet(req, res) {
  const firebaseUid = readUid(req.query.firebaseUid);
  if (!firebaseUid) {
    return res.status(400).json({ message: 'firebaseUid query param required' });
  }
  const users = await getUsers();
  const user = await users.findOne({ firebaseUid });
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  const prefs = user.preferences || {};
  const merged = {
    ...DEFAULT_PREFERENCES,
    ...prefs,
    quietHours: { ...DEFAULT_PREFERENCES.quietHours, ...(prefs.quietHours || {}) },
  };
  return res.status(200).json({ user: { ...user, preferences: merged } });
}

async function handlePatch(req, res) {
  const body = req.body || {};
  const firebaseUid = readUid(body.firebaseUid);
  const { preferences } = body;
  if (!firebaseUid) {
    return res.status(400).json({ message: 'firebaseUid is required' });
  }
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    return res.status(400).json({ message: 'preferences object is required' });
  }

  const updates = {};
  if (typeof preferences.muted === 'boolean') {
    updates['preferences.muted'] = preferences.muted;
  }
  if (typeof preferences.notifyFinales === 'boolean') {
    updates['preferences.notifyFinales'] = preferences.notifyFinales;
  }
  if (typeof preferences.preferredNotificationTime === 'string') {
    if (!TIME_PATTERN.test(preferences.preferredNotificationTime)) {
      return res.status(400).json({ message: 'preferredNotificationTime must match HH:MM' });
    }
    updates['preferences.preferredNotificationTime'] = preferences.preferredNotificationTime;
  }
  if (typeof preferences.timezone === 'string' && preferences.timezone.length > 0) {
    if (preferences.timezone.length > MAX_TIMEZONE_LENGTH) {
      return res.status(400).json({ message: 'timezone is not valid' });
    }
    updates['preferences.timezone'] = preferences.timezone;
  }
  if (typeof preferences.digestFrequency === 'string') {
    if (!VALID_DIGEST_FREQUENCIES.includes(preferences.digestFrequency)) {
      return res.status(400).json({
        message: `digestFrequency must be one of: ${VALID_DIGEST_FREQUENCIES.join(', ')}`,
      });
    }
    updates['preferences.digestFrequency'] = preferences.digestFrequency;
  }
  if (preferences.quietHours && typeof preferences.quietHours === 'object') {
    const qh = preferences.quietHours;
    if (typeof qh.enabled === 'boolean') {
      updates['preferences.quietHours.enabled'] = qh.enabled;
    }
    if (typeof qh.start === 'string') {
      if (!TIME_PATTERN.test(qh.start)) {
        return res.status(400).json({ message: 'quietHours.start must match HH:MM' });
      }
      updates['preferences.quietHours.start'] = qh.start;
    }
    if (typeof qh.end === 'string') {
      if (!TIME_PATTERN.test(qh.end)) {
        return res.status(400).json({ message: 'quietHours.end must match HH:MM' });
      }
      updates['preferences.quietHours.end'] = qh.end;
    }
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'No valid fields to update' });
  }

  updates.updatedAt = new Date();
  const users = await getUsers();
  const result = await users.findOneAndUpdate(
    { firebaseUid },
    { $set: updates },
    { returnDocument: 'after' },
  );
  if (!result) {
    return res.status(404).json({ message: 'User not found' });
  }
  return res.status(200).json({ user: result });
}

export default async function handler(req, res) {
  noStore(res);
  try {
    if (req.method === 'POST') return await handleUpsert(req, res);
    if (req.method === 'GET') return await handleGet(req, res);
    if (req.method === 'PATCH') return await handlePatch(req, res);
    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ message: 'Method not allowed' });
  } catch (err) {
    console.error('users/me error:', err);
    return res.status(500).json({ message: 'Internal error' });
  }
}
