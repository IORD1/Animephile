import { loadAnime } from '@/lib/anime-store';
import { parseId, cachePublic, noStore, sendUpstreamError } from '@/lib/api-utils';

// Waits on Jikan (bounded) when its copy is missing or stale.
export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const malId = parseId(req.query.malId);
  if (!malId) {
    return res.status(400).json({ message: 'malId must be a positive integer' });
  }

  try {
    const { anime, stale } = await loadAnime(malId);
    // A copy that could not be refreshed is only held briefly, so the fresh
    // one shows up soon after Jikan is reachable again.
    cachePublic(res, stale ? { browser: 0, cdn: 60, swr: 300 } : undefined);
    return res.status(200).json({ anime });
  } catch (err) {
    if (err?.name === 'JikanError') {
      return sendUpstreamError(res, err, 'Anime');
    }
    console.error(`anime/${malId} failed:`, err);
    noStore(res);
    return res.status(500).json({ message: 'Failed to load anime' });
  }
}
