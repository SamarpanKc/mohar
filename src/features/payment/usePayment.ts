import { and, eq, isNull, sql } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';

import { db } from '@/db/client';
import { accounts, categories, counterparties, ledgerEntries, transactions } from '@/db/schema';

function ledgerQuery(partyId: string) {
  return db
    .select({ amount: ledgerEntries.amount, kind: ledgerEntries.kind, transactionId: ledgerEntries.transaction_id })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.counterparty_id, partyId), isNull(ledgerEntries.deleted_at)));
}

/**
 * This payment's People entries and what the payee owes you without it (> 0: they
 * owe you), for the "Lent to …" and "… paid you back" switches. Live.
 */
export function usePaymentLedger(paymentId: string, partyId: string | null) {
  const { data } = useLiveQuery(ledgerQuery(partyId ?? ''), [partyId]);
  const own = data.filter((e) => e.transactionId === paymentId);
  return {
    lent: own.some((e) => e.kind === 'lent'),
    repaid: own.some((e) => e.kind === 'repayment'),
    owed: data.reduce((sum, e) => (e.transactionId === paymentId ? sum : sum + e.amount), 0),
  };
}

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
      toAccountId: transactions.to_account_id,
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
    // A transfer that came in has only the account it went into.
    .leftJoin(accounts, eq(sql`coalesce(${transactions.account_id}, ${transactions.to_account_id})`, accounts.id))
    .where(eq(transactions.id, id))
    .limit(1);
}

export type Payment = Awaited<ReturnType<typeof paymentQuery>>[number];

/** One transaction with its party, category and account, live. */
export function usePayment(id: string) {
  const { data, updatedAt } = useLiveQuery(paymentQuery(id), [id]);
  return { payment: data[0] as Payment | undefined, loading: updatedAt === undefined };
}
