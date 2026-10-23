// Every write the screens make, in one place. Edits mark rows dirty for sync;
// deletes are soft (AGENTS.md).
import { and, eq, isNull } from 'drizzle-orm';

import { db } from './client';
import { accounts, categories, counterparties, ledgerEntries, transactions, type AccountKind, type TxnDirection } from './schema';

const nowIso = () => new Date().toISOString();

export type TransactionPatch = Partial<{
  category_id: string | null;
  account_id: string | null;
  note: string | null;
  direction: TxnDirection;
  needs_review: boolean;
}>;

export function updateTransaction(id: string, patch: TransactionPatch): void {
  db.update(transactions)
    .set({ ...patch, dirty: 1, updated_at: nowIso() })
    .where(eq(transactions.id, id))
    .run();
}

/** Soft delete, together with any ledger entry it created. */
export function deleteTransaction(id: string): void {
  const at = nowIso();
  db.transaction((tx) => {
    tx.update(transactions).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(transactions.id, id)).run();
    tx.update(ledgerEntries)
      .set({ deleted_at: at, dirty: 1, updated_at: at })
      .where(and(eq(ledgerEntries.transaction_id, id), isNull(ledgerEntries.deleted_at)))
      .run();
  });
}

export function setDefaultCategory(counterpartyId: string, categoryId: string | null): void {
  db.update(counterparties)
    .set({ default_category_id: categoryId, dirty: 1, updated_at: nowIso() })
    .where(eq(counterparties.id, counterpartyId))
    .run();
}

const PERSON_HUES = ['sky', 'coral', 'amber', 'mint'] as const;

export function addPerson(name: string): string {
  const clean = name.trim();
  const row = db
    .insert(counterparties)
    .values({ name: clean, kind: 'person', hue: PERSON_HUES[clean.length % PERSON_HUES.length] })
    .returning({ id: counterparties.id })
    .get();
  return row.id;
}

export function addAccount(input: { name: string; kind: AccountKind; last4: string | null }): string {
  const row = db
    .insert(accounts)
    .values({ name: input.name.trim(), kind: input.kind, last4: input.last4 || null, institution: input.name.trim() })
    .returning({ id: accounts.id })
    .get();
  return row.id;
}

/**
 * Brings the balance with a person to zero: a payment in (they paid you back)
 * or out (you paid them back), plus the matching ledger entry.
 */
export function settleUp(input: { counterpartyId: string; balance: number; accountId: string | null }): string {
  const theyPay = input.balance > 0;
  const amount = Math.abs(input.balance);
  const at = nowIso();
  const categoryName = theyPay ? 'Repayment received' : 'Repayment paid';
  return db.transaction((tx) => {
    const category = tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.name, categoryName), isNull(categories.deleted_at)))
      .get();
    const txn = tx
      .insert(transactions)
      .values({
        direction: theyPay ? 'in' : 'out',
        amount,
        occurred_at: at,
        counterparty_id: input.counterpartyId,
        category_id: category?.id ?? null,
        account_id: input.accountId,
        source: 'manual',
      })
      .returning({ id: transactions.id })
      .get();
    tx.insert(ledgerEntries)
      .values({
        counterparty_id: input.counterpartyId,
        transaction_id: txn.id,
        amount: -input.balance,
        kind: 'repayment',
        occurred_at: at,
      })
      .run();
    return txn.id;
  });
}
