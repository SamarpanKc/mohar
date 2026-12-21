// Whether amounts are hidden right now, on every screen at once. Follows "Hide amounts when
// opened" until an eye button is used; that choice lasts until Mohar is started again.
import { useSyncExternalStore } from 'react';

import { track } from './analytics';
import { useSettings } from './settings';

let chosen: boolean | null = null;
const listeners = new Set<() => void>();

export function setAmountsHidden(hidden: boolean): void {
  track('amounts_visibility_toggled', { hidden });
  chosen = hidden;
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAmountsHidden(): boolean {
  const { hideAmountsOnOpen } = useSettings();
  const choice = useSyncExternalStore(subscribe, () => chosen);
  return choice ?? hideAmountsOnOpen;
}
