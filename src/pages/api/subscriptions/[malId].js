import { getUsers, getSubscriptions } from '@/lib/db/collections';
import { readUid, parseId, noStore } from '@/lib/api-utils';

export default async function handler(req, res) {
  noStore(res);

  if (req.method !== 'DELETE') {
    res.setHeader('Allow', 'DELETE');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const malId = parseId(req.query.malId);
  if (!malId) {
    return res.status(400).json({ message: 'malId must be a positive integer' });
  }

  const firebaseUid = readUid(req.body?.firebaseUid);
  if (!firebaseUid) {
    return res.status(400).json({ message: 'firebaseUid is required' });
  }

  try {
    const users = await getUsers();
    const user = await users.findOne({ firebaseUid }, { projection: { _id: 1 } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const subscriptions = await getSubscriptions();
    const result = await subscriptions.deleteOne({ userId: user._id, malId });

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: 'Subscription not found' });
    }
    return res.status(200).json({ deleted: true });
  } catch (err) {
    console.error('unfollow failed:', err);
    return res.status(500).json({ message: 'Failed to unfollow' });
  }
}
