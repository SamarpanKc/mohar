import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { accounts, categories, counterparties, transactions } from '@/db/schema';

function paymentQuery(id: string) {
  return db
    .select({
      id: transactions.id,
      amount: transactions.amount,
      direction: transactions.direction,
      occurredAt: transactions.occurred_at,
      note: transactions.note,
      source: transactions.source,
      needsReview: transactions.needs_review,
      deletedAt: transactions.deleted_at,
      accountId: transactions.account_id,
      categoryId: transactions.category_id,
      partyId: counterparties.id,
      partyName: counterparties.name,
      partyKind: counterparties.kind,
      partyHue: counterparties.hue,
      partyDefaultCategoryId: counterparties.default_category_id,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      categoryDirection: categories.direction,
      accountName: accounts.name,
      accountKind: accounts.kind,
      accountLast4: accounts.last4,
      accountInstitution: accounts.institution,
    })
    .from(transactions)
    .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
    .leftJoin(categories, eq(transactions.category_id, categories.id))
    .leftJoin(accounts, eq(transactions.account_id, accounts.id))
    .where(eq(transactions.id, id))
    .limit(1);
}

export type Payment = Awaited<ReturnType<typeof paymentQuery>>[number];

/** One transaction with its party, category and account, live. */
export function usePayment(id: string) {
  const { data, updatedAt } = useLiveQuery(paymentQuery(id), [id]);
  return { payment: data[0] as Payment | undefined, loading: updatedAt === undefined };
}
