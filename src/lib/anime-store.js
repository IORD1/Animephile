// Server-side read-through cache for single anime / manga documents.
// Imported by API routes only.
import { getAnimes, getMangas, getJikanCache } from './db/collections';
import { getAnimeById, getMangaById } from './jikan';
import { jikanToAnimeDoc, jikanToMangaDoc } from './anime-utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const FRESH_CHANGING_MS = DAY_MS; // airing or not yet aired
const FRESH_SETTLED_MS = 7 * DAY_MS; // finished
const RETRY_BACKOFF_MS = 15 * 60 * 1000;

// Used when a cached copy exists, so a slow Jikan never holds the page long.
const REFRESH_OPTIONS = { budgetMs: 4000, retries: 1 };

function timeOf(value) {
  const t = value ? new Date(value).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
}

function isFresh(doc) {
  const changing = doc.airing || /not yet aired/i.test(doc.status || '');
  const maxAge = changing ? FRESH_CHANGING_MS : FRESH_SETTLED_MS;
  return Date.now() - timeOf(doc.refreshedAt) < maxAge;
}

function triedRecently(doc) {
  return Date.now() - timeOf(doc.refreshAttemptAt) < RETRY_BACKOFF_MS;
}

// The home page lists are cached as full Jikan items, so an anime or manga the
// visitor just clicked is usually already in hand without another Jikan call.
async function findInListCache(malId, kind) {
  const cache = await getJikanCache();
  const hit = await cache.findOne(
    { endpoint: kind === 'manga' ? 'manga' : { $ne: 'manga' }, 'data.mal_id': malId },
    {
      projection: { fetchedAt: 1, data: { $elemMatch: { mal_id: malId } } },
      sort: { fetchedAt: -1 },
    },
  );
  const item = hit?.data?.[0];
  if (!item || typeof item.title !== 'string') return null;
  return { item, fetchedAt: hit.fetchedAt };
}

async function upsert(col, malId, fields) {
  const update = {
    $set: fields,
    $setOnInsert: { cachedAt: new Date() },
    $unset: { refreshAttemptAt: '' },
  };
  const options = { upsert: true, returnDocument: 'after' };
  try {
    return await col.findOneAndUpdate({ malId }, update, options);
  } catch (err) {
    // Two requests inserting the same new document race on the unique index.
    if (err?.code !== 11000) throw err;
    return col.findOneAndUpdate({ malId }, update, options);
  }
}

async function saveAnime(item, refreshedAt = new Date()) {
  const doc = jikanToAnimeDoc(item);
  return upsert(await getAnimes(), doc.malId, { ...doc, refreshedAt: new Date(refreshedAt) });
}

async function saveManga(item, refreshedAt = new Date()) {
  const doc = jikanToMangaDoc(item);
  return upsert(await getMangas(), doc.malId, { ...doc, refreshedAt: new Date(refreshedAt) });
}

// Returns { anime, stale }. Throws a JikanError only when there is nothing
// cached to fall back on.
export async function loadAnime(malId) {
  const animes = await getAnimes();
  let doc = await animes.findOne({ malId });
  if (doc && isFresh(doc)) return { anime: doc, stale: false };

  if (!doc) {
    const listed = await findInListCache(malId, 'anime');
    if (listed) {
      doc = await saveAnime(listed.item, listed.fetchedAt);
      if (isFresh(doc)) return { anime: doc, stale: false };
    }
  }

  if (doc && triedRecently(doc)) return { anime: doc, stale: true };

  try {
    const item = await getAnimeById(malId, doc ? REFRESH_OPTIONS : undefined);
    return { anime: await saveAnime(item), stale: false };
  } catch (err) {
    if (!doc) throw err;
    console.error(`anime ${malId}: refresh failed, serving cached copy:`, err.message);
    await animes
      .updateOne({ malId }, { $set: { refreshAttemptAt: new Date() } })
      .catch(() => {});
    return { anime: doc, stale: true };
  }
}

// Makes sure a followed anime has a document for the subscriptions list to
// join against. Best effort: the detail route fills it in later if this fails.
export async function ensureAnimeCached(malId) {
  const animes = await getAnimes();
  if (await animes.findOne({ malId }, { projection: { _id: 1 } })) return;

  const listed = await findInListCache(malId, 'anime');
  if (listed) {
    await saveAnime(listed.item, listed.fetchedAt);
    return;
  }
  await saveAnime(await getAnimeById(malId, REFRESH_OPTIONS));
}

// Manga documents are cached for good, as before.
export async function loadManga(malId) {
  const mangas = await getMangas();
  const cached = await mangas.findOne({ malId });
  if (cached) return cached;

  const listed = await findInListCache(malId, 'manga');
  if (listed) return saveManga(listed.item, listed.fetchedAt);

  return saveManga(await getMangaById(malId));
}
