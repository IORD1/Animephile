import { useEffect, useSyncExternalStore } from 'react';
import { useSubscriptions } from './useSubscriptions';

// Unread-notification count, shared between the nav badge and the inbox so
// marking something read updates the badge immediately. The value is kept
// across page navigations (no badge flicker) and re-checked at most once a
// minute.
const REVALIDATE_MS = 60 * 1000;
const INITIAL = { uid: null, unread: null, fetchedAt: 0 };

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

function loadUnread(uid) {
  if (!uid) return;
  if (state.uid !== uid) {
    inflight = null;
    setState({ uid, unread: null, fetchedAt: 0 });
  } else if (Date.now() - state.fetchedAt < REVALIDATE_MS) {
    return;
  }
  if (inflight === uid) return;
  inflight = uid;

  fetch(`/api/notifications?firebaseUid=${encodeURIComponent(uid)}&unreadOnly=1&countOnly=1`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (state.uid !== uid) return;
      if (typeof d?.unreadCount === 'number') {
        setState({ unread: d.unreadCount, fetchedAt: Date.now() });
      }
    })
    .catch(() => {})
    .finally(() => {
      if (inflight === uid) inflight = null;
    });
}

// Called by the inbox, which already knows the exact number.
export function setUnreadCount(uid, count) {
  if (!uid || typeof count !== 'number') return;
  setState({ uid, unread: Math.max(0, count), fetchedAt: Date.now() });
}

export function useNavCounts(uid) {
  const snap = useSyncExternalStore(subscribe, () => state, () => INITIAL);
  const { subs, loaded } = useSubscriptions();

  useEffect(() => {
    if (uid) loadUnread(uid);
    else if (state.uid) setState(INITIAL);
  }, [uid]);

  return {
    subs: uid && loaded ? subs.length : null,
    unread: uid && snap.uid === uid ? snap.unread : null,
  };
}
