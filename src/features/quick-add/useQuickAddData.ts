import { asc, desc, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { accounts, categories, counterparties, transactions, type Account, type Category, type Counterparty } from '@/db/schema';

const accountsQuery = db.select().from(accounts).where(isNull(accounts.deleted_at)).orderBy(asc(accounts.name));
const categoriesQuery = db.select().from(categories).where(isNull(categories.deleted_at));
const partiesQuery = db
  .select()
  .from(counterparties)
  .where(isNull(counterparties.deleted_at))
  .orderBy(asc(counterparties.name));
const usageQuery = db
  .select({
    counterpartyId: transactions.counterparty_id,
    categoryId: transactions.category_id,
    accountId: transactions.account_id,
    source: transactions.source,
    occurredAt: transactions.occurred_at,
  })
  .from(transactions)
  .where(isNull(transactions.deleted_at))
  .orderBy(desc(transactions.occurred_at));

export type Usage = Awaited<typeof usageQuery>[number];

export type QuickAddData = {
  accounts: Account[];
  categories: Category[];
  parties: Counterparty[];
  usage: Usage[];
};

/** Everything Quick add reads, live from SQLite. */
export function useQuickAddData(): QuickAddData {
  const a = useLiveQuery(accountsQuery);
  const c = useLiveQuery(categoriesQuery);
  const p = useLiveQuery(partiesQuery);
  const u = useLiveQuery(usageQuery);
  return { accounts: a.data, categories: c.data, parties: p.data, usage: u.data };
}

/** Default "With": the last account used on a manual entry, else Cash. */
export function defaultAccount(data: QuickAddData): Account | undefined {
  const last = data.usage.find((u) => u.source === 'manual' && u.accountId)?.accountId;
  return data.accounts.find((a) => a.id === last) ?? data.accounts.find((a) => a.kind === 'cash') ?? data.accounts[0];
}

const CHIP_COUNT = 4;

/** 4 most used with this party, else overall top 4, for the direction. Starter order fills gaps. */
export function topCategories(
  data: QuickAddData,
  direction: 'in' | 'out',
  partyId: string | null,
): Category[] {
  const pool = data.categories.filter((c) => c.direction === direction);
  const countBy = (rows: readonly Usage[]) => {
    const counts = new Map<string, number>();
    for (const r of rows) if (r.categoryId) counts.set(r.categoryId, (counts.get(r.categoryId) ?? 0) + 1);
    return counts;
  };
  const rank = (counts: Map<string, number>) =>
    pool
      .filter((c) => (counts.get(c.id) ?? 0) > 0)
      .sort((x, y) => (counts.get(y.id) ?? 0) - (counts.get(x.id) ?? 0));

  const forParty = partyId ? rank(countBy(data.usage.filter((u) => u.counterpartyId === partyId))) : [];
  const base = forParty.length > 0 ? forParty : rank(countBy(data.usage));
  const picked = [...base];
  for (const c of pool) if (!picked.includes(c)) picked.push(c);
  return picked.slice(0, CHIP_COUNT);
}

/** The category most recently used with each party. */
export function lastCategoryByParty(data: QuickAddData): Map<string, Category> {
  const map = new Map<string, Category>();
  for (const u of data.usage) {
    if (!u.counterpartyId || !u.categoryId || map.has(u.counterpartyId)) continue;
    const cat = data.categories.find((c) => c.id === u.categoryId);
    if (cat) map.set(u.counterpartyId, cat);
  }
  return map;
}

export function findById<T extends { id: string }>(rows: readonly T[], id: string | null | undefined): T | undefined {
  return id ? rows.find((r) => r.id === id) : undefined;
}

