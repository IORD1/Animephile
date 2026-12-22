import { getAnimes } from '@/lib/db/collections';
import { clampInt, cachePublic, noStore } from '@/lib/api-utils';

const MAX_QUERY_LENGTH = 100;
const MAX_FILTER_VALUES = 12;
const MAX_FILTER_LENGTH = 60;
const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;
const MAX_PAGE = 500;

// Never sent to clients: the full upstream payload and cache bookkeeping.
const HIDDEN = { rawJikan: 0, refreshAttemptAt: 0 };

// Adult-only titles stay out of the public catalog.
const NOT_ADULT = { 'rawJikan.rating': { $not: /^Rx/ } };

const FACETS = {
  genres: [
    { $unwind: '$genres' },
    { $group: { _id: '$genres', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 12 },
  ],
  statuses: [
    { $group: { _id: '$status', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 8 },
  ],
};

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Accepts "a,b", repeated params, or both.
function parseList(raw) {
  const parts = Array.isArray(raw) ? raw : [raw];
  const values = parts
    .filter((part) => typeof part === 'string')
    .flatMap((part) => part.split(','))
    .map((part) => part.trim())
    .filter((part) => part && part.length <= MAX_FILTER_LENGTH);
  return [...new Set(values)].slice(0, MAX_FILTER_VALUES);
}

function parseMinScore(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(10, Math.max(0, n));
}

function parseQuery(query) {
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, MAX_QUERY_LENGTH).trim() : '';
  return {
    q,
    genres: parseList(query.genre),
    statuses: parseList(query.status),
    minScore: parseMinScore(query.minScore),
    limit: clampInt(query.limit, { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT }),
    page: clampInt(query.page, { min: 1, max: MAX_PAGE, fallback: 1 }),
  };
}

function baseFilter({ genres, statuses, minScore }) {
  const filter = { ...NOT_ADULT, genres: { $ne: 'Hentai' } };
  if (genres.length) filter.genres.$in = genres;
  if (statuses.length) filter.status = { $in: statuses };
  if (minScore != null) filter.score = { $gte: minScore };
  return filter;
}

// Results, total and sidebar counts all come from the same filter, so the
// numbers shown next to each genre and status always add up to the result set.
async function run(animes, filter, { sort, projection, skip, limit }) {
  const [results, total, facets] = await Promise.all([
    animes.find(filter, { projection }).sort(sort).skip(skip).limit(limit).toArray(),
    animes.countDocuments(filter),
    animes.aggregate([{ $match: filter }, { $facet: FACETS }]).toArray(),
  ]);
  return { results, total, facets: facets[0] || { genres: [], statuses: [] } };
}

function byTitle(animes, base, q, page) {
  const regex = new RegExp(escapeRegex(q), 'i');
  const filter = {
    ...base,
    $or: [{ title: regex }, { titleEnglish: regex }, { titleJapanese: regex }],
  };
  return run(animes, filter, { ...page, sort: { score: -1, malId: 1 }, projection: HIDDEN });
}

async function search(animes, params) {
  const { q, limit } = params;
  const base = baseFilter(params);
  const page = { skip: (params.page - 1) * limit, limit };

  if (!q) {
    // Browsing without a query is a ranking, so unrated titles are left out.
    const filter = { ...base, score: { ...(base.score || {}), $ne: null } };
    return run(animes, filter, { ...page, sort: { score: -1, malId: 1 }, projection: HIDDEN });
  }

  let found;
  try {
    found = await run(animes, { ...base, $text: { $search: q } }, {
      ...page,
      sort: { _searchScore: { $meta: 'textScore' }, malId: 1 },
      projection: { ...HIDDEN, _searchScore: { $meta: 'textScore' } },
    });
  } catch (err) {
    // No usable text index: match on the titles instead.
    console.error('text search failed, falling back to title match:', err.message);
    return byTitle(animes, base, q, page);
  }

  // Text search only matches whole words, so "narut" finds nothing. Try the
  // titles before reporting an empty result.
  if (found.total === 0) return byTitle(animes, base, q, page);
  return found;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const params = parseQuery(req.query);

  try {
    const animes = await getAnimes();
    const t0 = Date.now();
    const { results, total, facets } = await search(animes, params);
    const took = Date.now() - t0;

    cachePublic(res, { browser: 30, cdn: 120, swr: 600 });
    return res.status(200).json({
      results,
      total,
      took,
      page: params.page,
      limit: params.limit,
      facets,
      query: {
        q: params.q,
        genres: params.genres,
        statuses: params.statuses,
        minScore: params.minScore,
      },
    });
  } catch (err) {
    console.error('search failed:', err);
    noStore(res);
    return res.status(500).json({ message: 'Search failed' });
  }
}
