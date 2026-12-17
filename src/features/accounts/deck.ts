// Which card is in front and what follows it. The cards are a ring: the front one
// goes to the back and the next comes forward, forever. Pure.

export type Deck = {
  /** Account ids, front to back when read from `front` and wrapping round. */
  ring: readonly string[];
  front: string | null;
  /** How the ring last changed, so the stack can move into its new shape. */
  entry: 'still' | 'closeUp' | 'flyIn';
};

export const EMPTY_DECK: Deck = { ring: [], front: null, entry: 'still' };

/** x mod n, never negative. */
export function wrap(x: number, n: number): number {
  'worklet';
  return ((x % n) + n) % n;
}

/**
 * The deck for the accounts there are now. Cards keep their places when the list is
 * re-sorted. New ones go to the back, or to the front when selected; when the front
 * card is gone, the one behind it takes over. Returns `deck` itself if nothing changed.
 */
export function nextDeck(deck: Deck, ids: readonly string[], selectedId: string | null): Deck {
  const present = new Set(ids);
  const known = new Set(deck.ring);
  const added = ids.filter((id) => !known.has(id));
  const kept = deck.ring.filter((id) => present.has(id));
  const start = deck.front === null ? 0 : Math.max(0, deck.ring.indexOf(deck.front));
  const heir = [...deck.ring.slice(start), ...deck.ring.slice(0, start)].find((id) => present.has(id)) ?? ids[0] ?? null;
  const front = selectedId !== null && present.has(selectedId) ? selectedId : heir;

  if (added.length === 0 && kept.length === deck.ring.length) {
    return front === deck.front ? deck : { ...deck, front };
  }
  // Just before the front card is the back of the stack.
  const at = heir === null ? 0 : Math.max(0, kept.indexOf(heir));
  const ring = [...kept.slice(0, at), ...added, ...kept.slice(at)];
  const entry =
    deck.ring.length === 0 ? 'still' : front !== null && added.includes(front) ? 'flyIn' : kept.length < deck.ring.length ? 'closeUp' : 'still';
  return { ring, front, entry };
}
