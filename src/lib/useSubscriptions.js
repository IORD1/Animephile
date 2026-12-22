import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useAuth } from './AuthContext';
import { toast } from './toast';

// One subscription list per signed-in user, shared by everything on screen
// (nav badge, follow buttons, the profile table). It is fetched once per
// session instead of once per component, and follow/unfollow update it in
// place so no part of the UI goes stale.
const EMPTY_SUBS = [];
const EMPTY_PENDING = {};
const INITIAL = { uid: null, subs: EMPTY_SUBS, loaded: false, error: null, pending: EMPTY_PENDING };

let state = INITIAL;
let inflight = null;
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setPending(malId, on) {
  const pending = { ...state.pending };
  if (on) pending[malId] = true;
  else delete pending[malId];
  setState({ pending: Object.keys(pending).length ? pending : EMPTY_PENDING });
}

function load(uid, { force = false } = {}) {
  if (!uid) return Promise.resolve();
  if (state.uid !== uid) {
    inflight = null;
    setState({ ...INITIAL, uid });
  } else if (state.loaded && !force) {
    return Promise.resolve();
  }
  if (inflight && inflight.uid === uid) return inflight.promise;

  const promise = fetch(`/api/subscriptions?firebaseUid=${encodeURIComponent(uid)}`)
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load subscriptions (${r.status})`);
      return r.json();
    })
    .then((d) => {
      if (state.uid === uid) setState({ subs: d.subscriptions || EMPTY_SUBS, loaded: true, error: null });
    })
    .catch((err) => {
      if (state.uid === uid) setState({ loaded: true, error: err.message || 'Could not load subscriptions' });
    })
    .finally(() => {
      if (inflight && inflight.promise === promise) inflight = null;
    });

  inflight = { uid, promise };
  return promise;
}

function toAnimeSummary(animeData) {
  if (!animeData) return null;
  // Accepts either a raw Jikan item (mal_id, title_english…) or one of our
  // cached anime docs (malId, titleEnglish…).
  return {
    malId: animeData.malId ?? animeData.mal_id,
    title: animeData.title,
    titleEnglish: animeData.titleEnglish ?? animeData.title_english ?? null,
    titleJapanese: animeData.titleJapanese ?? animeData.title_japanese ?? null,
    imageUrl:
      animeData.imageUrl ||
      animeData.images?.webp?.large_image_url ||
      animeData.images?.jpg?.large_image_url ||
      null,
    status: animeData.status || null,
    episodes: typeof animeData.episodes === 'number' ? animeData.episodes : null,
    broadcast: animeData.broadcast || null,
    genres: (animeData.genres || []).map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean),
  };
}

export function useSubscriptions() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const email = user?.email || null;
  const snap = useSyncExternalStore(subscribe, () => state, () => INITIAL);

  useEffect(() => {
    if (uid) load(uid);
    else if (state.uid) {
      inflight = null;
      setState(INITIAL);
    }
  }, [uid]);

  // Never show one account's list to another during a sign-in switch.
  const mine = snap.uid === uid ? snap : INITIAL;
  const subIds = useMemo(() => new Set(mine.subs.map((s) => s.malId)), [mine.subs]);

  const isFollowing = useCallback((malId) => subIds.has(Number(malId)), [subIds]);

  const follow = useCallback(
    async (malIdRaw, animeTitle, animeData) => {
      const malId = Number(malIdRaw);
      if (!uid || !malId || !animeTitle) {
        return { added: false, reason: 'missing-args' };
      }
      if (state.pending[malId]) return { added: false, reason: 'pending' };

      setPending(malId, true);
      try {
        const res = await fetch('/api/subscriptions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ firebaseUid: uid, email, malId, animeTitle, animeData }),
        });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const result = await res.json();

        if ((result.added || result.alreadySubscribed) && state.uid === uid) {
          if (!state.subs.some((s) => s.malId === malId)) {
            setState({
              subs: [
                {
                  malId,
                  animeTitle,
                  createdAt: new Date().toISOString(),
                  anime: toAnimeSummary(animeData),
                },
                ...state.subs,
              ],
            });
          }
        }
        if (result.added) toast(`Following ${animeTitle}`);
        else if (result.alreadySubscribed) toast(`Already following ${animeTitle}`);
        else toast(`Could not follow ${animeTitle}`, { tone: 'red' });
        return result;
      } catch {
        toast(`Could not follow ${animeTitle}. Try again.`, { tone: 'red' });
        return { added: false, reason: 'request-failed' };
      } finally {
        setPending(malId, false);
      }
    },
    [uid, email],
  );

  const unfollow = useCallback(
    async (malIdRaw) => {
      const malId = Number(malIdRaw);
      if (!uid || !malId) return { removed: false };
      if (state.pending[malId]) return { removed: false };

      const existing = state.subs.find((s) => s.malId === malId);
      const title = existing?.anime?.titleEnglish || existing?.anime?.title || existing?.animeTitle || 'this series';
      setPending(malId, true);
      try {
        const res = await fetch(`/api/subscriptions/${malId}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ firebaseUid: uid }),
        });
        // 404 means it was already gone, which is the outcome we wanted.
        if (!res.ok && res.status !== 404) throw new Error(`status ${res.status}`);
        if (state.uid === uid) {
          setState({ subs: state.subs.filter((s) => s.malId !== malId) });
        }
        toast(`Unfollowed ${title}`);
        return { removed: true };
      } catch {
        toast(`Could not unfollow ${title}. Try again.`, { tone: 'red' });
        return { removed: false };
      } finally {
        setPending(malId, false);
      }
    },
    [uid],
  );

  const refresh = useCallback(() => load(uid, { force: true }), [uid]);

  return {
    subs: mine.subs,
    subIds,
    loaded: mine.loaded,
    error: mine.error,
    pending: mine.pending,
    isFollowing,
    follow,
    unfollow,
    refresh,
  };
}
