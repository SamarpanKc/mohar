// Recognising the same shop or person across spellings. Pure.
import type { PartyKind } from '@/db/schema';

/** "BHAT-BHATENI Supermarket" and "Bhat Bhateni supermarket" share a key. */
export function nameKey(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
}

type Party = { name: string; aliases: readonly string[]; kind: PartyKind };

const MIN_PREFIX = 8;

/**
 * The saved party this name belongs to: its name or a spelling seen before
 * (aliases) matches exactly once punctuation and case are gone. For shops, a
 * longer form of the same name also matches ("Shyam Kirana" and "Shyam Kirana
 * Pasal"); never for people, where "Ram Thapa" and "Ram Thapa Magar" can differ.
 */
export function findParty<T extends Party>(parties: readonly T[], name: string, kind: PartyKind): T | undefined {
  return findInIndex(indexParties(parties), name, kind);
}

/** Keys worked out once, so a 90-day import doesn't redo them for every SMS. */
export type PartyIndex<T extends Party> = { exact: Map<string, T>; entries: { party: T; keys: string[] }[] };

export function indexParties<T extends Party>(parties: readonly T[]): PartyIndex<T> {
  const exact = new Map<string, T>();
  const entries = parties.map((party) => {
    const keys = [party.name, ...party.aliases].map(nameKey).filter(Boolean);
    // The first party with a key keeps it, as a list search would.
    for (const key of keys) if (!exact.has(key)) exact.set(key, party);
    return { party, keys };
  });
  return { exact, entries };
}

export function findInIndex<T extends Party>(index: PartyIndex<T>, name: string, kind: PartyKind): T | undefined {
  const key = nameKey(name);
  if (!key) return undefined;
  const exact = index.exact.get(key);
  if (exact || kind === 'person') return exact;
  return index.entries.find(({ party, keys }) => party.kind !== 'person' && keys.some((other) => {
    const [short, long] = other.length < key.length ? [other, key] : [key, other];
    return short.length >= MIN_PREFIX && long.startsWith(short);
  }))?.party;
}

/** Spellings to remember for `party` after seeing `name`, or null when nothing is new. */
export function withAlias(party: Party, name: string): string[] | null {
  const key = nameKey(name);
  if (!key || nameKey(party.name) === key || party.aliases.some((a) => nameKey(a) === key)) return null;
  return [...party.aliases, name];
}
