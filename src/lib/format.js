// Small display helpers shared by pages. Client-side only; no data access.

// 3200000 -> "3.2M", 120400 -> "120K", 950 -> "950"
export function formatCount(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

// MyAnimeList's status strings are long; these fit a chip or a stat cell.
export function shortStatus(status) {
  if (!status) return 'UNKNOWN';
  const s = status.toLowerCase();
  if (s.includes('currently')) return 'AIRING';
  if (s.includes('finished')) return 'FINISHED';
  if (s.includes('not yet')) return 'UPCOMING';
  if (s.includes('publishing')) return 'ONGOING';
  if (s.includes('hiatus')) return 'ON HIATUS';
  if (s.includes('discontinued')) return 'DISCONTINUED';
  return status.toUpperCase();
}

export function truncate(text, n = 240) {
  if (!text) return '';
  const cleaned = String(text).replace(/\s+/g, ' ').trim();
  return cleaned.length > n ? `${cleaned.slice(0, n).trim()}…` : cleaned;
}

// English title when there is one, for raw Jikan items and cached docs alike.
export function displayTitle(item) {
  if (!item) return '';
  return item.titleEnglish || item.title_english || item.title || item.animeTitle || '';
}

// Anime seasons run by calendar quarter: winter is Jan-Mar, fall is Oct-Dec.
export function currentSeasonLabel(date = new Date()) {
  const season = ['WINTER', 'SPRING', 'SUMMER', 'FALL'][Math.floor(date.getMonth() / 3)];
  return `${season} SEASON ${date.getFullYear()}`;
}

// Fetch JSON and throw a readable error for non-2xx responses.
export async function getJson(url, options) {
  const res = await fetch(url, options);
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const detail = [body?.error, body?.message].find((v) => typeof v === 'string' && v);
    const err = new Error(detail || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return body;
}
