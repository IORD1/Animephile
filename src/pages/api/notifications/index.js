import { getNotifications, getUsers, getAnimes } from '@/lib/db/collections';
import { readUid, clampInt, noStore } from '@/lib/api-utils';

const VALID_TYPES = new Set(['episode', 'finale', 'digest', 'news']);
const UNREAD = [{ readAt: null }, { readAt: { $exists: false } }];

function isOn(value) {
  return value === '1' || value === 'true';
}

export default async function handler(req, res) {
  noStore(res);

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const { type, unreadOnly, countOnly, limit } = req.query;
  const firebaseUid = readUid(req.query.firebaseUid);
  if (!firebaseUid) {
    return res.status(400).json({ message: 'firebaseUid query param required' });
  }

  try {
    const users = await getUsers();
    const user = await users.findOne({ firebaseUid }, { projection: { _id: 1 } });
    const userId = user?._id;

    if (isOn(countOnly)) {
      if (!userId) return res.status(200).json({ unreadCount: 0 });
      const notifications = await getNotifications();
      const unreadCount = await notifications.countDocuments({ userId, $or: UNREAD });
      return res.status(200).json({ unreadCount });
    }

    if (!userId) {
      return res.status(200).json({ notifications: [], unreadCount: 0, total: 0 });
    }

    const match = { userId };
    if (typeof type === 'string' && VALID_TYPES.has(type)) {
      match.type = type;
    }
    if (isOn(unreadOnly)) {
      match.$or = UNREAD;
    }

    const notifications = await getNotifications();
    const cap = clampInt(limit, { min: 1, max: 200, fallback: 50 });

    // The list never carries the stored email HTML: it is several KB per row
    // and nothing in the list view renders it.
    const [docs, unreadCount] = await Promise.all([
      notifications
        .find(match, { projection: { bodyHtml: 0 } })
        .sort({ sentAt: -1, _id: -1 })
        .limit(cap)
        .toArray(),
      notifications.countDocuments({ userId, $or: UNREAD }),
    ]);

    const animeById = new Map();
    const malIds = [...new Set(docs.map((d) => d.malId).filter((id) => Number.isInteger(id)))];
    if (malIds.length > 0) {
      const animes = await getAnimes();
      const animeDocs = await animes
        .find({ malId: { $in: malIds } }, { projection: { rawJikan: 0, refreshAttemptAt: 0 } })
        .toArray();
      for (const doc of animeDocs) animeById.set(doc.malId, doc);
    }

    const list = docs.map((d) => {
      const anime = animeById.get(d.malId);
      return anime ? { ...d, anime } : d;
    });

    return res.status(200).json({ notifications: list, unreadCount, total: list.length });
  } catch (err) {
    console.error('notifications list failed:', err);
    return res.status(500).json({ message: 'Failed to load notifications' });
  }
}
