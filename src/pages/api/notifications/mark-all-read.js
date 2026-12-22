import { getNotifications, getUsers } from '@/lib/db/collections';
import { readUid, noStore } from '@/lib/api-utils';

export default async function handler(req, res) {
  noStore(res);

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ message: 'Method not allowed' });
  }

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
    const result = await notifications.updateMany(
      { userId: user._id, $or: [{ readAt: null }, { readAt: { $exists: false } }] },
      { $set: { readAt: new Date() } },
    );
    return res.status(200).json({ marked: result.modifiedCount });
  } catch (err) {
    console.error('mark-all-read failed:', err);
    return res.status(500).json({ message: 'Failed to mark all read' });
  }
}
