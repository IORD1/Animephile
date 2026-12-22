// Small input and response helpers shared by the API routes.

const INT32_MAX = 2147483647;

// Request bodies are JSON, so a "string" field can arrive as an object such as
// { "$ne": null } and be run as a Mongo operator. Only accept real strings.
export function cleanString(value, maxLength = 200) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  return trimmed;
}

export function readUid(value) {
  return cleanString(value, 128);
}

// MyAnimeList ids are positive 32-bit integers ("12abc" and "1e3" are not ids).
export function parseId(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 && value <= INT32_MAX ? value : null;
  }
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 && n <= INT32_MAX ? n : null;
}

export function clampInt(value, { min, max, fallback }) {
  const n = typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : NaN;
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// Public catalog data: identical for everyone, so the CDN may hold it briefly
// and keep serving it while it refreshes in the background.
export function cachePublic(res, { browser = 60, cdn = 300, swr = 600 } = {}) {
  res.setHeader('Cache-Control', `public, max-age=${browser}, s-maxage=${cdn}, stale-while-revalidate=${swr}`);
}

export function noStore(res) {
  res.setHeader('Cache-Control', 'no-store');
}

// Maps a failed Jikan call to a response: 404 only when Jikan itself says the
// entry does not exist, otherwise "temporarily unavailable".
export function sendUpstreamError(res, err, what) {
  noStore(res);
  if (err?.name === 'JikanError' && err.status === 404) {
    return res.status(404).json({ message: `${what} not found` });
  }
  return res.status(503).json({
    message: `${what} is temporarily unavailable. Please try again in a moment.`,
    retryable: true,
  });
}
