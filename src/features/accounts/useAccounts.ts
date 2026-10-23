import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { accounts, transactions, type Account } from '@/db/schema';

const accountsQuery = db.select().from(accounts).where(isNull(accounts.deleted_at));
const movesQuery = db
  .select({
    accountId: transactions.account_id,
    toAccountId: transactions.to_account_id,
    direction: transactions.direction,
    amount: transactions.amount,
    occurredAt: transactions.occurred_at,
  })
  .from(transactions)
  .where(isNull(transactions.deleted_at));

export type AccountSummary = {
  account: Account;
  /** opening balance + money in − money out, minor units. */
  balance: number;
  monthOut: number;
  monthIn: number;
  lastActivity: Date | null;
  count: number;
};

/** Every account with its balance and this month's in and out. Live. */
export function useAccounts(range: { start: Date; end: Date }): { accounts: AccountSummary[]; loading: boolean } {
  const a = useLiveQuery(accountsQuery);
  const m = useLiveQuery(movesQuery);
  const start = range.start.getTime();
  const end = range.end.getTime();

  const map = new Map<string, AccountSummary>(
    a.data.map((account) => [
      account.id,
      { account, balance: account.opening_balance, monthOut: 0, monthIn: 0, lastActivity: null, count: 0 },
    ]),
  );
  for (const move of m.data) {
    const at = new Date(move.occurredAt);
    const inMonth = at.getTime() >= start && at.getTime() < end;
    const from = move.accountId ? map.get(move.accountId) : undefined;
    if (from) {
      const sign = move.direction === 'in' ? 1 : -1;
      from.balance += sign * move.amount;
      from.count += 1;
      if (inMonth) {
        if (sign > 0) from.monthIn += move.amount;
        else from.monthOut += move.amount;
      }
      if (!from.lastActivity || at > from.lastActivity) from.lastActivity = at;
    }
    const to = move.direction === 'transfer' && move.toAccountId ? map.get(move.toAccountId) : undefined;
    if (to) {
      to.balance += move.amount;
      if (inMonth) to.monthIn += move.amount;
    }
  }
  // Most used first: it becomes the big card.
  const list = [...map.values()].sort((x, y) => y.count - x.count || x.account.name.localeCompare(y.account.name));
  return { accounts: list, loading: a.updatedAt === undefined || m.updatedAt === undefined };
}

/** "2 h ago", "just now", "3 days ago" */
export function timeAgo(date: Date, now: Date, s: { justNow: string; minutesAgo: (n: number) => string; hoursAgo: (n: number) => string; daysAgo: (n: number) => string }): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 1) return s.justNow;
  if (minutes < 60) return s.minutesAgo(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return s.hoursAgo(hours);
  return s.daysAgo(Math.floor(hours / 24));
}
