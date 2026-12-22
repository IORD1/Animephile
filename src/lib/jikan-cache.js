import { getJikanCache } from './db/collections';
import { getTopAnime, getScheduleForDay, getTodayName, getManga, JikanError } from './jikan';
import { isAdultEntry } from './anime-utils';

const TTL_DAY = 24 * 60 * 60;
const TTL_SCHEDULE = 6 * 60 * 60;

// How long a visitor waits for a stale list to refresh before getting the
// stale copy instead, and how long to stop retrying after a failed refresh.
const STALE_WAIT_MS = 6000;
const RETRY_BACKOFF_MS = 5 * 60 * 1000;

function fetcherFor(endpoint) {
  if (endpoint === 'top/anime') return () => getTopAnime();
  if (endpoint === 'top/anime?filter=airing') return () => getTopAnime('airing');
  if (endpoint === 'manga') return () => getManga();
  if (endpoint.startsWith('schedules/')) {
    const day = endpoint.slice('schedules/'.length);
    return () => getScheduleForDay(day);
  }
  throw new Error(`unknown endpoint: ${endpoint}`);
}

function ttlFor(endpoint) {
  if (endpoint === 'top/anime') return TTL_DAY;
  if (endpoint === 'top/anime?filter=airing') return TTL_DAY;
  if (endpoint === 'manga') return TTL_DAY;
  if (endpoint.startsWith('schedules/')) return TTL_SCHEDULE;
  throw new Error(`unknown endpoint: ${endpoint}`);
}

function withoutAdult(items) {
  return (Array.isArray(items) ? items : []).filter((item) => !isAdultEntry(item));
}

async function doRefresh(endpoint) {
  const cache = await getJikanCache();
  try {
    const data = withoutAdult(await fetcherFor(endpoint)());
    // None of these lists is ever legitimately empty; an empty answer is an
    // upstream hiccup and must not replace good cached data.
    if (data.length === 0) {
      throw new JikanError(`Jikan returned an empty list for ${endpoint}`, { status: 502, code: 'EMPTY' });
    }

    const now = new Date();
    await cache.updateOne(
      { endpoint },
      {
        $set: { data, fetchedAt: now, ttlSeconds: ttlFor(endpoint) },
        $unset: { refreshFailedAt: '' },
      },
      { upsert: true },
    );
    return { data, fetchedAt: now };
  } catch (err) {
    await cache
      .updateOne({ endpoint }, { $set: { refreshFailedAt: new Date() } })
      .catch(() => {});
    throw err;
  }
}

// Concurrent requests for the same stale list share one upstream refresh.
const inflight = new Map();

function refresh(endpoint) {
  let pending = inflight.get(endpoint);
  if (!pending) {
    pending = doRefresh(endpoint).finally(() => inflight.delete(endpoint));
    inflight.set(endpoint, pending);
  }
  return pending;
}

function settleWithin(promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns { data, fetchedAt, stale }.
//
// A stale entry is refreshed before answering. Serverless functions are frozen
// once the response is sent, so a refresh left running in the background never
// finishes. If the refresh fails or takes too long the stale copy is served,
// unless `requireFresh` is set, in which case the error is thrown instead.
export async function getCachedJikan(endpoint, { requireFresh = false } = {}) {
  const cache = await getJikanCache();
  const cached = await cache.findOne({ endpoint });

  if (!cached) {
    const refreshed = await refresh(endpoint);
    return { ...refreshed, stale: false };
  }

  const ageMs = Date.now() - new Date(cached.fetchedAt).getTime();
  if (ageMs <= ttlFor(endpoint) * 1000) {
    return { data: withoutAdult(cached.data), fetchedAt: cached.fetchedAt, stale: false };
  }

  if (requireFresh) {
    const refreshed = await refresh(endpoint);
    return { ...refreshed, stale: false };
  }

  const failedAt = cached.refreshFailedAt ? new Date(cached.refreshFailedAt).getTime() : 0;
  if (Date.now() - failedAt > RETRY_BACKOFF_MS) {
    const refreshed = await settleWithin(
      refresh(endpoint).catch((err) => {
        console.error(`refresh failed for ${endpoint}, serving stale data:`, err.message);
        return null;
      }),
      STALE_WAIT_MS,
    );
    if (refreshed) return { ...refreshed, stale: false };
  }

  return { data: withoutAdult(cached.data), fetchedAt: cached.fetchedAt, stale: true };
}

export const RESOLVE_ENDPOINTS = {
  top: () => 'top/anime',
  airing: () => 'top/anime?filter=airing',
  today: () => `schedules/${getTodayName()}`,
  manga: () => 'manga',
};
