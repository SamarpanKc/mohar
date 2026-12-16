import { desc, eq, isNull, sql } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';

import { db } from '@/db/client';
import { accounts, categories, counterparties, transactions } from '@/db/schema';

const timelineQuery = db
  .select({
    id: transactions.id,
    amount: transactions.amount,
    direction: transactions.direction,
    occurredAt: transactions.occurred_at,
    paymentMethod: transactions.payment_method,
    merchantCode: transactions.merchant_code,
    reviewKey: transactions.review_key,
    autoSorted: transactions.auto_sorted,
    unsorted: transactions.unsorted,
    needsReview: transactions.needs_review,
    partyId: transactions.counterparty_id,
    partyName: counterparties.name,
    /** Other spellings of the payee, so search finds every one. */
    partyAliases: counterparties.aliases,
    partyKind: counterparties.kind,
    note: transactions.note,
    partyHue: counterparties.hue,
    categoryId: transactions.category_id,
    categoryName: categories.name,
    categoryIcon: categories.icon,
    categoryHue: categories.hue,
    excluded: categories.excluded_from_spending,
    accountId: transactions.account_id,
    toAccountId: transactions.to_account_id,
    accountName: accounts.name,
    accountKind: accounts.kind,
    accountLast4: accounts.last4,
  })
  .from(transactions)
  .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
  .leftJoin(categories, eq(transactions.category_id, categories.id))
  // A wallet load received has only the account it went into.
  .leftJoin(accounts, eq(sql`coalesce(${transactions.account_id}, ${transactions.to_account_id})`, accounts.id))
  .where(isNull(transactions.deleted_at))
  .orderBy(desc(transactions.occurred_at));

export type TimelineRow = Awaited<typeof timelineQuery>[number];

/** Every live transaction, newest first. Re-runs whenever transactions change. */
export function useTimelineRows() {
  const { data, updatedAt, error } = useLiveQuery(timelineQuery);
  return { rows: data, loading: updatedAt === undefined && !error, error };
}
