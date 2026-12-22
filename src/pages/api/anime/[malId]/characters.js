import { getAnimeCharacters } from '@/lib/db/collections';
import { getAnimeCharactersById } from '@/lib/jikan';
import { parseId, cachePublic, noStore, sendUpstreamError } from '@/lib/api-utils';

const MAX_CHARACTERS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;
const TTL_MS = 30 * DAY_MS;
const EMPTY_TTL_MS = DAY_MS; // a cast that is not listed yet is checked again sooner
const RETRY_BACKOFF_MS = 15 * 60 * 1000;
const REFRESH_OPTIONS = { budgetMs: 4000, retries: 1 };

function timeOf(value) {
  const t = value ? new Date(value).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
}

function imageOf(images, format) {
  const url = images?.[format]?.image_url;
  return { image_url: typeof url === 'string' ? url : null };
}

function trimVoiceActor(actor) {
  return {
    language: actor?.language ?? null,
    person: { name: actor?.person?.name ?? null },
  };
}

function trimCharacter(entry) {
  const character = entry.character || {};
  const actors = Array.isArray(entry.voice_actors) ? entry.voice_actors : [];
  const japanese = actors.find((a) => a?.language === 'Japanese');
  const other = actors.find((a) => a && a !== japanese);

  return {
    character: {
      mal_id: character.mal_id ?? null,
      name: character.name ?? null,
      images: { webp: imageOf(character.images, 'webp'), jpg: imageOf(character.images, 'jpg') },
    },
    role: entry.role ?? null,
    voice_actors: [japanese, other].filter(Boolean).map(trimVoiceActor),
  };
}

// Jikan returns the entire cast with every dub (megabytes for long-running
// shows). The page shows a handful: main cast first, then the most popular.
function pickCharacters(list) {
  return (Array.isArray(list) ? list : [])
    .filter((entry) => entry && entry.character)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const mainFirst = (b.entry.role === 'Main') - (a.entry.role === 'Main');
      if (mainFirst) return mainFirst;
      return (b.entry.favorites || 0) - (a.entry.favorites || 0) || a.index - b.index;
    })
    .slice(0, MAX_CHARACTERS)
    .map(({ entry }) => trimCharacter(entry));
}

function respond(res, characters, source) {
  cachePublic(res, source === 'stale-cache' ? { browser: 0, cdn: 60, swr: 300 } : undefined);
  return res.status(200).json({ characters, source });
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
    const col = await getAnimeCharacters();
    const cached = await col.findOne({ malId });
    let known = null;

    if (cached) {
      known = cached.trimmed ? cached.characters || [] : pickCharacters(cached.characters);
      if (!cached.trimmed) {
        // Cached before trimming existed: shrink the stored copy once.
        await col
          .updateOne({ malId }, { $set: { characters: known, trimmed: true } })
          .catch((err) => console.error(`anime/${malId}/characters: could not shrink cache:`, err.message));
      }

      const maxAge = known.length > 0 ? TTL_MS : EMPTY_TTL_MS;
      if (Date.now() - timeOf(cached.cachedAt) < maxAge) return respond(res, known, 'cache');
      if (Date.now() - timeOf(cached.refreshAttemptAt) < RETRY_BACKOFF_MS) {
        return respond(res, known, 'stale-cache');
      }
    }

    let list;
    try {
      list = await getAnimeCharactersById(malId, known ? REFRESH_OPTIONS : undefined);
    } catch (err) {
      if (err?.name !== 'JikanError') throw err;
      if (!known) return sendUpstreamError(res, err, 'Characters');
      console.error(`anime/${malId}/characters: refresh failed, serving cached copy:`, err.message);
      await col
        .updateOne({ malId }, { $set: { refreshAttemptAt: new Date() } })
        .catch(() => {});
      return respond(res, known, 'stale-cache');
    }

    const characters = pickCharacters(list);
    await col.updateOne(
      { malId },
      { $set: { characters, trimmed: true, cachedAt: new Date() }, $unset: { refreshAttemptAt: '' } },
      { upsert: true },
    );
    return respond(res, characters, 'fresh');
  } catch (err) {
    console.error(`anime/${malId}/characters failed:`, err);
    noStore(res);
    return res.status(500).json({ message: 'Failed to load characters' });
  }
}
