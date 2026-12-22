import { ObjectId } from 'mongodb';
import { getNotifications, getUsers } from '@/lib/db/collections';
import { readUid, noStore } from '@/lib/api-utils';

export default async function handler(req, res) {
  noStore(res);

  if (req.method !== 'PATCH') {
    res.setHeader('Allow', 'PATCH');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const { id } = req.query;
  if (typeof id !== 'string' || !/^[0-9a-fA-F]{24}$/.test(id)) {
    return res.status(400).json({ message: 'Invalid notification id' });
  }
  const { read } = req.body || {};
  const firebaseUid = readUid(req.body?.firebaseUid);
  if (!firebaseUid) {
    return res.status(400).json({ message: 'firebaseUid required' });
  }

  try {
    const users = await getUsers();
    const user = await users.findOne({ firebaseUid }, { projection: { _id: 1 } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const notifications = await getNotifications();
    const result = await notifications.findOneAndUpdate(
      { _id: new ObjectId(id), userId: user._id },
      { $set: { readAt: read === false ? null : new Date() } },
      { returnDocument: 'after', projection: { bodyHtml: 0 } },
    );
    if (!result) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    return res.status(200).json({ notification: result });
  } catch (err) {
    console.error('notifications patch failed:', err);
    return res.status(500).json({ message: 'Failed to update notification' });
  }
}
