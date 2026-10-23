import { desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { accounts, categories, counterparties, transactions } from '@/db/schema';

const timelineQuery = db
  .select({
    id: transactions.id,
    amount: transactions.amount,
    direction: transactions.direction,
    occurredAt: transactions.occurred_at,
    needsReview: transactions.needs_review,
    partyName: counterparties.name,
    partyKind: counterparties.kind,
    partyHue: counterparties.hue,
    categoryName: categories.name,
    categoryIcon: categories.icon,
    categoryHue: categories.hue,
    excluded: categories.excluded_from_spending,
    accountName: accounts.name,
    accountKind: accounts.kind,
    accountLast4: accounts.last4,
  })
  .from(transactions)
  .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
  .leftJoin(categories, eq(transactions.category_id, categories.id))
  .leftJoin(accounts, eq(transactions.account_id, accounts.id))
  .where(isNull(transactions.deleted_at))
  .orderBy(desc(transactions.occurred_at));

export type TimelineRow = Awaited<typeof timelineQuery>[number];

/** Every live transaction, newest first. Re-runs whenever transactions change. */
export function useTimelineRows() {
  const { data, updatedAt, error } = useLiveQuery(timelineQuery);
  return { rows: data, loading: updatedAt === undefined && !error, error };
}
