import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { accounts, transactions, type Account } from '@/db/schema';

import { accountBalance, effectOn, type BalanceSource, type Move } from './balance';

const accountsQuery = db.select().from(accounts).where(isNull(accounts.deleted_at));
const movesQuery = db
  .select({
    id: transactions.id,
    accountId: transactions.account_id,
    toAccountId: transactions.to_account_id,
    direction: transactions.direction,
    amount: transactions.amount,
    occurredAt: transactions.occurred_at,
    balanceAfter: transactions.balance_after,
  })
  .from(transactions)
  .where(isNull(transactions.deleted_at));

export type AccountSummary = {
  account: Account;
  /** Newest known balance (bank SMS or yours) plus payments after it, minor units. */
  balance: number;
  source: BalanceSource;
  /** Bank balance minus Mohar's sum at the latest SMS; null when they agree or can't be compared. */
  gap: number | null;
  monthOut: number;
  monthIn: number;
  lastActivity: Date | null;
  count: number;
};

export function summarise(list: readonly Account[], moves: readonly Move[], range: { start: Date; end: Date }): AccountSummary[] {
  const start = range.start.getTime();
  const end = range.end.getTime();
  const summaries = list.map((account): AccountSummary => {
    const { balance, source, gap } = accountBalance(account, moves);
    const summary: AccountSummary = { account, balance, source, gap, monthOut: 0, monthIn: 0, lastActivity: null, count: 0 };
    for (const move of moves) {
      const effect = effectOn(account.id, move);
      if (move.accountId !== account.id && !(move.direction === 'transfer' && move.toAccountId === account.id)) continue;
      const at = new Date(move.occurredAt);
      summary.count += 1;
      if (at.getTime() >= start && at.getTime() < end) {
        if (effect > 0) summary.monthIn += effect;
        else summary.monthOut -= effect;
      }
      if (!summary.lastActivity || at > summary.lastActivity) summary.lastActivity = at;
    }
    return summary;
  });
  // Most used first: it becomes the big card.
  return summaries.sort((x, y) => y.count - x.count || x.account.name.localeCompare(y.account.name));
}

/** Every account with its balance and this month's in and out. Live. */
export function useAccounts(range: { start: Date; end: Date }): { accounts: AccountSummary[]; loading: boolean } {
  const a = useLiveQuery(accountsQuery);
  const m = useLiveQuery(movesQuery);
  return { accounts: summarise(a.data, m.data, range), loading: a.updatedAt === undefined || m.updatedAt === undefined };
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
