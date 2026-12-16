// One "Undo" for the whole app, so it survives the screen that offered it closing.
import { useSyncExternalStore } from 'react';

export type UndoOffer = { message: string; undo: () => void };

const SHOWN_MS = 5200;
let offer: UndoOffer | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: UndoOffer | null) {
  if (timer) clearTimeout(timer);
  timer = next ? setTimeout(() => set(null), SHOWN_MS) : null;
  offer = next;
  for (const l of listeners) l();
}

export function offerUndo(message: string, undo: () => void): void {
  set({ message, undo });
}

export function takeUndo(): void {
  const current = offer;
  set(null);
  current?.undo();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUndoOffer(): UndoOffer | null {
  return useSyncExternalStore(subscribe, () => offer);
}
