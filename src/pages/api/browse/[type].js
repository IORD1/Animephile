import { getCachedJikan, RESOLVE_ENDPOINTS } from '@/lib/jikan-cache';
import { cachePublic, noStore } from '@/lib/api-utils';

// Waits on Jikan (bounded) when its copy is missing or stale.
export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const { type } = req.query;
  const resolver =
    typeof type === 'string' && Object.hasOwn(RESOLVE_ENDPOINTS, type) ? RESOLVE_ENDPOINTS[type] : null;

  if (!resolver) {
    return res.status(400).json({
      message: `type must be one of: ${Object.keys(RESOLVE_ENDPOINTS).join(', ')}`,
    });
  }

  try {
    const result = await getCachedJikan(resolver());
    // Stale data is only held for a minute so a successful refresh shows up fast.
    cachePublic(res, result.stale ? { browser: 0, cdn: 60, swr: 300 } : undefined);
    return res.status(200).json(result);
  } catch (err) {
    console.error(`browse/${type} failed:`, err);
    noStore(res);
    if (err?.name === 'JikanError') {
      return res.status(503).json({
        message: 'This list is temporarily unavailable. Please try again in a moment.',
        retryable: true,
      });
    }
    return res.status(500).json({ message: 'Failed to load' });
  }
}
