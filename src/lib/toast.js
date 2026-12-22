import { useSyncExternalStore } from 'react';

// Tiny app-wide toast queue. Any module can call toast(); <Toaster /> in
// _app.js renders whatever is queued.
const EMPTY = [];
let toasts = EMPTY;
let nextId = 1;
const listeners = new Set();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function dismissToast(id) {
  const next = toasts.filter((t) => t.id !== id);
  if (next.length === toasts.length) return;
  toasts = next.length ? next : EMPTY;
  emit();
}

export function toast(message, { tone = 'ink', duration = 2800 } = {}) {
  if (!message || typeof window === 'undefined') return null;
  const id = nextId;
  nextId += 1;
  // Keep the stack short so a burst of follows doesn't cover the page.
  toasts = [...toasts.slice(-2), { id, message, tone }];
  emit();
  window.setTimeout(() => dismissToast(id), duration);
  return id;
}

export function useToasts() {
  return useSyncExternalStore(subscribe, () => toasts, () => EMPTY);
}
