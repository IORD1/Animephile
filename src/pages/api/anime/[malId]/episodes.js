import { getAnimeEpisodes } from '@/lib/db/collections';
import { getAnimeEpisodesPage, JIKAN_PAGE_GAP_MS } from '@/lib/jikan';
import { parseId, cachePublic, noStore, sendUpstreamError } from '@/lib/api-utils';

const TTL_MS = 24 * 60 * 60 * 1000;
const RETRY_BACKOFF_MS = 15 * 60 * 1000;
const PAGE_SIZE = 100; // Jikan's fixed episode page size
const MIN_TAIL = 10; // a shorter last page is topped up from the page before it
const FETCH_BUDGET_MS = 8000;
const REFRESH_BUDGET_MS = 5000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function timeOf(value) {
  const t = value ? new Date(value).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
}

// MyAnimeList sometimes lists an episode before it airs.
function hasAired(episode, now) {
  if (!episode?.aired) return true;
  const t = new Date(episode.aired).getTime();
  return Number.isNaN(t) || t <= now;
}

// Long-running shows span many pages of 100. Only the newest page is kept,
// together with the overall count.
async function fetchLatestEpisodes(malId, budgetMs) {
  const deadline = Date.now() + budgetMs;
  const first = await getAnimeEpisodesPage(malId, 1, { deadline });
  const lastPage = Math.max(1, Number(first.pagination.last_visible_page) || 1);
  if (lastPage === 1) {
    return { episodes: first.data, total: first.data.length };
  }

  await sleep(JIKAN_PAGE_GAP_MS);
  const last = await getAnimeEpisodesPage(malId, lastPage, { deadline });
  const total = (lastPage - 1) * PAGE_SIZE + last.data.length;
  if (last.data.length >= MIN_TAIL) {
    return { episodes: last.data, total };
  }

  let previous = first.data;
  if (lastPage > 2) {
    await sleep(JIKAN_PAGE_GAP_MS);
    previous = (await getAnimeEpisodesPage(malId, lastPage - 1, { deadline })).data;
  }
  return { episodes: [...previous, ...last.data].slice(-PAGE_SIZE), total };
}

// Documents written before `total` existed hold page 1 only. That is the whole
// list when the page is not full; a full page may have more behind it.
function isComplete(doc) {
  return Number.isInteger(doc.total) || doc.episodes.length < PAGE_SIZE;
}

function respond(res, doc, source) {
  const now = Date.now();
  const all = Array.isArray(doc.episodes) ? doc.episodes : [];
  const episodes = all.filter((episode) => hasAired(episode, now));
  const known = Number.isInteger(doc.total) ? doc.total : all.length;
  const total = Math.max(episodes.length, known - (all.length - episodes.length));

  cachePublic(res, source === 'stale-cache' ? { browser: 0, cdn: 60, swr: 300 } : undefined);
  return res.status(200).json({ episodes, total, source });
}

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
    const col = await getAnimeEpisodes();
    const found = await col.findOne({ malId });
    // An incomplete document (the first 100 episodes of a longer show) is not
    // a usable fallback: it would report the wrong count and the wrong
    // "latest" episodes. It only counts as cached once it has been refetched.
    const cached = found && Array.isArray(found.episodes) && isComplete(found) ? found : null;
    const triedRecently = Boolean(found) && Date.now() - timeOf(found.refreshAttemptAt) < RETRY_BACKOFF_MS;

    if (cached && Date.now() - timeOf(cached.cachedAt) < TTL_MS) {
      return respond(res, cached, 'cache');
    }
    if (triedRecently) {
      if (cached) return respond(res, cached, 'stale-cache');
      return sendUpstreamError(res, null, 'Episodes');
    }

    let latest;
    try {
      latest = await fetchLatestEpisodes(malId, cached ? REFRESH_BUDGET_MS : FETCH_BUDGET_MS);
    } catch (err) {
      if (err?.name !== 'JikanError') throw err;
      if (found) {
        await col
          .updateOne({ malId }, { $set: { refreshAttemptAt: new Date() } })
          .catch(() => {});
      }
      if (!cached) return sendUpstreamError(res, err, 'Episodes');
      console.error(`anime/${malId}/episodes: refresh failed, serving cached copy:`, err.message);
      return respond(res, cached, 'stale-cache');
    }

    const doc = { episodes: latest.episodes, total: latest.total, cachedAt: new Date() };
    await col.updateOne(
      { malId },
      { $set: doc, $unset: { refreshAttemptAt: '' } },
      { upsert: true },
    );
    return respond(res, doc, 'fresh');
  } catch (err) {
    console.error(`anime/${malId}/episodes failed:`, err);
    noStore(res);
    return res.status(500).json({ message: 'Failed to load episodes' });
  }
}
