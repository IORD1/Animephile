import { getDb } from '../mongo';

// `npm run db:setup` creates every index. These calls only cover a database
// that was set up before a collection existed, so they run once per server
// instance and never hold up a request.
const ensured = new Set();

function ensureIndex(col, id, keys, options) {
  if (ensured.has(id)) return;
  ensured.add(id);
  col.createIndex(keys, options).catch((err) => {
    console.error(`could not ensure index ${id}:`, err.message);
  });
}

export async function getUsers() {
  return (await getDb()).collection('users');
}

export async function getSubscriptions() {
  return (await getDb()).collection('subscriptions');
}

export async function getAnimes() {
  const col = (await getDb()).collection('animes');
  ensureIndex(col, 'animes.score_rank', { score: -1, malId: 1 }, { name: 'score_rank' });
  return col;
}

export async function getJikanCache() {
  return (await getDb()).collection('jikanCache');
}

export async function getNotifications() {
  return (await getDb()).collection('notifications');
}

export async function getAnimeEpisodes() {
  const col = (await getDb()).collection('animeEpisodes');
  ensureIndex(col, 'animeEpisodes.malId', { malId: 1 }, { unique: true, name: 'malId_unique' });
  return col;
}

export async function getAnimeCharacters() {
  const col = (await getDb()).collection('animeCharacters');
  ensureIndex(col, 'animeCharacters.malId', { malId: 1 }, { unique: true, name: 'malId_unique' });
  return col;
}

export async function getMangas() {
  const col = (await getDb()).collection('mangas');
  ensureIndex(col, 'mangas.malId', { malId: 1 }, { unique: true, name: 'malId_unique' });
  return col;
}
