// One bank account, however its SMS mask the number. Pure.
import type { AccountKind } from '@/db/schema';

import { nameKey } from './parties';

/**
 * Banks show different tails of the same number ("0012XXXX345", "XXXX2345").
 * Two numbers are one account when they are equal or one ends with the other
 * (3+ digits). "4821" and "5678" are two accounts.
 */
export function numbersMatch(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 3 && long.endsWith(short);
}

type AccountLike = { id: string; kind: AccountKind; institution: string | null; name: string; last4: string | null; aliases: readonly string[] };
const numbersOf = (a: AccountLike) => [...(a.last4 ? [a.last4] : []), ...a.aliases];
const same = (a: AccountLike, b: AccountLike) => numbersOf(a).some((x) => numbersOf(b).some((y) => numbersMatch(x, y)));

/**
 * Accounts that are one account, as [merge this, into this] pairs, into the one
 * with more payments (`counts`): same kind and bank with matching numbers; every
 * Cash account; same-bank wallets or accounts with no number; and a no-number
 * account when its bank has exactly one numbered account. Ambiguous cases stay.
 */
export function accountMerges(accounts: readonly AccountLike[], counts: Readonly<Record<string, number>>): [string, string][] {
  const groups = new Map<string, AccountLike[]>();
  for (const account of accounts) {
    const key = account.kind === 'cash' ? 'cash' : `${account.kind}|${nameKey(account.institution ?? account.name)}`;
    groups.set(key, [...(groups.get(key) ?? []), account]);
  }
  const busiest = (list: AccountLike[]) => list.reduce((best, a) => ((counts[a.id] ?? 0) > (counts[best.id] ?? 0) ? a : best));
  const merges: [string, string][] = [];
  const into = (list: AccountLike[]) => {
    if (list.length < 2) return;
    const target = busiest(list);
    for (const a of list) if (a !== target) merges.push([a.id, target.id]);
  };
  for (const [key, list] of groups) {
    if (key === 'cash') { into(list); continue; }
    const bare = list.filter((a) => numbersOf(a).length === 0);
    const clusters: AccountLike[][] = [];
    for (const a of list.filter((x) => numbersOf(x).length > 0)) {
      const cluster = clusters.find((c) => c.some((b) => same(a, b)));
      if (cluster) cluster.push(a); else clusters.push([a]);
    }
    if (clusters.length === 0) { into(bare); continue; }
    for (const cluster of clusters) into(cluster);
    if (clusters.length === 1 && bare.length > 0) {
      const target = busiest(clusters[0]);
      for (const a of bare) merges.push([a.id, target.id]);
    }
  }
  return merges;
}

// The demo payments early dev builds added on their own (src/db/seed-demo.ts ROWS).
const DEMO: readonly [string, 'in' | 'out', number][] = [
  ['Himalayan Java', 'out', 450], ['Pathao', 'out', 230], ['Ram Shrestha', 'out', 2000],
  ['Bhatbhateni Supermarket', 'out', 3240], ['Sagarmatha Digital', 'in', 85000], ['NTC', 'out', 500],
  ['Momo Hut', 'out', 175], ['WorldLink', 'out', 1120],
];
export const DEMO_ACCOUNTS: readonly { name: string; institution: string; last4: string | null }[] = [
  { name: 'Nabil', institution: 'Nabil Bank', last4: '4821' },
  { name: 'NIC Asia', institution: 'NIC Asia Bank', last4: '0193' },
  { name: 'eSewa', institution: 'eSewa', last4: null },
];
export const DEMO_PARTIES: readonly string[] = [...new Set(DEMO.map(([name]) => name))];

/** A seeded demo payment: a demo payee, its exact amount and direction, and no SMS key (real SMS always have one). */
export function isDemoPayment(row: { partyName: string | null; direction: string; amount: number; sourceKey: string | null }): boolean {
  if (row.sourceKey) return false;
  return DEMO.some(([name, direction, rupees]) =>
    name === row.partyName && direction === row.direction && (row.amount === rupees * 100 || row.amount === rupees));
}
