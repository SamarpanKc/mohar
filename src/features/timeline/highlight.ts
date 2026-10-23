// The id of a just-saved transaction, so its row can flash brandSoft once.
import { useSyncExternalStore } from 'react';

let current: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function highlightTransaction(id: string): void {
  current = id;
  emit();
}

export function clearHighlight(id: string): void {
  if (current !== id) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHighlightedId(): string | null {
  return useSyncExternalStore(subscribe, () => current);
}
