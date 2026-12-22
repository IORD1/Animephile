// Thin client for the public Jikan v4 API (https://docs.api.jikan.moe).
// Jikan is slow and rate limited (3 req/s, 60 req/min), so every call here has
// a timeout, a small retry budget, and throws a JikanError that carries the
// upstream status so callers can tell "does not exist" from "try again later".

const JIKAN_BASE = (process.env.JIKAN_BASE_URL || 'https://api.jikan.moe/v4').replace(/\/+$/, '');

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const ATTEMPT_TIMEOUT_MS = 6000;
const DEFAULT_BUDGET_MS = 9000;
const DEFAULT_RETRIES = 2;
const PAGE_GAP_MS = 350;
const MAX_SCHEDULE_PAGES = 8;
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export class JikanError extends Error {
  constructor(message, { status = null, code = 'HTTP', path = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'JikanError';
    this.status = status;
    this.code = code;
    this.path = path;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(res, attempt) {
  const retryAfter = Number(res?.headers?.get('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 2000);
  return 500 * attempt;
}

// Fetches one Jikan path and returns the whole JSON body ({ data, pagination }).
// `deadline` (epoch ms) lets a caller share one time budget across several pages.
export async function jikanRequest(path, { budgetMs = DEFAULT_BUDGET_MS, retries = DEFAULT_RETRIES, deadline } = {}) {
  const until = deadline ?? Date.now() + budgetMs;
  let lastError = null;

  for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
    const remaining = until - Date.now();
    if (remaining < 250) break;

    let wait = 300 * attempt;
    let res = null;
    try {
      res = await fetch(`${JIKAN_BASE}${path}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(Math.min(ATTEMPT_TIMEOUT_MS, remaining)),
      });
    } catch (err) {
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      lastError = new JikanError(`Jikan ${path} ${timedOut ? 'timed out' : 'is unreachable'}`, {
        status: timedOut ? 504 : 503,
        code: timedOut ? 'TIMEOUT' : 'NETWORK',
        path,
        cause: err,
      });
    }

    if (res?.ok) {
      try {
        return await res.json();
      } catch (err) {
        lastError = new JikanError(`Jikan ${path} returned an unreadable body`, {
          status: 502, code: 'PARSE', path, cause: err,
        });
      }
    } else if (res) {
      res.body?.cancel().catch(() => {});
      lastError = new JikanError(`Jikan ${path} failed: ${res.status}`, { status: res.status, path });
      // 404 and other client errors are final; only overload and outages are retried.
      if (!RETRYABLE.has(res.status)) throw lastError;
      wait = backoffMs(res, attempt);
    }

    if (attempt <= retries) {
      const left = until - Date.now();
      if (left < wait + 250) break;
      await sleep(wait);
    }
  }

  throw lastError || new JikanError(`Jikan ${path} timed out`, { status: 504, code: 'TIMEOUT', path });
}

async function jikanData(path, options) {
  const json = await jikanRequest(path, options);
  return json?.data;
}

function asList(data, path) {
  if (!Array.isArray(data)) {
    throw new JikanError(`Jikan ${path} returned no list`, { status: 502, code: 'PARSE', path });
  }
  return data;
}

function asItem(data, path) {
  if (!data || typeof data !== 'object' || typeof data.mal_id !== 'number') {
    throw new JikanError(`Jikan ${path} returned no item`, { status: 502, code: 'PARSE', path });
  }
  return data;
}

// Day names follow UTC so they line up with the UTC date key the cron uses.
export function getTodayName() {
  return DAYS[new Date().getUTCDay()];
}

export async function getTopAnime(filter, options) {
  const path = `/top/anime?sfw=true${filter ? `&filter=${encodeURIComponent(filter)}` : ''}`;
  return asList(await jikanData(path, options), path);
}

// Jikan writes broadcast days as "Tuesdays".
function airsOn(item, day) {
  const broadcastDay = item?.broadcast?.day;
  return typeof broadcastDay === 'string' && broadcastDay.toLowerCase().startsWith(day);
}

// A day's schedule spans several pages of 25. Fetch them all: the notification
// cron only emails subscribers of shows that appear in this list.
export async function getScheduleForDay(day, { budgetMs = 25000 } = {}) {
  if (!DAYS.includes(day)) {
    throw new JikanError(`unknown schedule day: ${day}`, { status: 400, code: 'BAD_DAY' });
  }
  const until = Date.now() + budgetMs;
  const seen = new Set();
  const items = [];

  for (let page = 1; page <= MAX_SCHEDULE_PAGES; page += 1) {
    const path = `/schedules?filter=${day}&sfw=true&page=${page}`;
    const json = await jikanRequest(path, { deadline: until });
    for (const item of asList(json?.data, path)) {
      if (typeof item?.mal_id !== 'number' || seen.has(item.mal_id)) continue;
      // Checked here too, so a day filter that upstream ignores can never put
      // another day's shows into today's list (and into notification emails).
      if (!airsOn(item, day)) continue;
      seen.add(item.mal_id);
      items.push(item);
    }
    const pagination = json?.pagination || {};
    const more = pagination.has_next_page === true || page < (Number(pagination.last_visible_page) || 1);
    if (!more) break;
    await sleep(PAGE_GAP_MS);
  }

  return items;
}

export function getTodaySchedule(options) {
  return getScheduleForDay(getTodayName(), options);
}

export async function getManga(options) {
  const path = '/manga?sfw=true';
  return asList(await jikanData(path, options), path);
}

export async function getAnimeById(malId, options) {
  const path = `/anime/${malId}`;
  return asItem(await jikanData(path, options), path);
}

// One page (100 episodes) plus Jikan's pagination block.
export async function getAnimeEpisodesPage(malId, page = 1, options) {
  const path = `/anime/${malId}/episodes?page=${page}`;
  const json = await jikanRequest(path, options);
  return { data: asList(json?.data, path), pagination: json?.pagination || {} };
}

export async function getAnimeEpisodesById(malId, page = 1, options) {
  return (await getAnimeEpisodesPage(malId, page, options)).data;
}

export async function getAnimeCharactersById(malId, options) {
  const path = `/anime/${malId}/characters`;
  return asList(await jikanData(path, options), path);
}

export async function getMangaById(malId, options) {
  const path = `/manga/${malId}`;
  return asItem(await jikanData(path, options), path);
}

export const JIKAN_PAGE_GAP_MS = PAGE_GAP_MS;
