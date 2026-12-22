import { loadManga } from '@/lib/anime-store';
import { parseId, cachePublic, noStore, sendUpstreamError } from '@/lib/api-utils';

// Waits on Jikan (bounded) when its copy is missing or stale.
export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const malId = parseId(req.query.id);
  if (!malId) {
    return res.status(400).json({ message: 'id must be a positive integer' });
  }

  try {
    const manga = await loadManga(malId);
    cachePublic(res);
    return res.status(200).json({ manga });
  } catch (err) {
    if (err?.name === 'JikanError') {
      return sendUpstreamError(res, err, 'Manga');
    }
    console.error(`manga/${malId} failed:`, err);
    noStore(res);
    return res.status(500).json({ message: 'Failed to load manga' });
  }
}
