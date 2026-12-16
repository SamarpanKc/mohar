// One shared "now" for every screen. It changes at midnight and whenever the app comes
// back to the front, so "Today", the month and the reminder never lag a day behind, and it
// stays the same object in between, so nothing is worked out again without a reason.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

let now = new Date();
const listeners = new Set<() => void>();
let midnight: ReturnType<typeof setTimeout> | null = null;
let appState: { remove: () => void } | null = null;

function refresh() {
  now = new Date();
  arm();
  for (const l of listeners) l();
}

function arm() {
  if (midnight) clearTimeout(midnight);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  midnight = setTimeout(refresh, next.getTime() - now.getTime());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!appState) {
    appState = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    appState?.remove();
    appState = null;
    if (midnight) clearTimeout(midnight);
    midnight = null;
  };
}

export function useNow(): Date {
  return useSyncExternalStore(subscribe, () => now);
}
