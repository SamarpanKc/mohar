// Keeps one card per real account. Runs on launch, after each sync and each SMS scan:
// - once: removes the demo data early dev builds added on their own (it synced, so
//   it came back on every install), matched exactly so nothing real is touched;
// - always: merges accounts that are one account (src/lib/accountNumbers.ts), and
//   categories that repeat a name (src/lib/categoryMerges.ts).
import { and, eq, inArray, isNull, or } from 'drizzle-orm';

import { DEMO_ACCOUNTS, DEMO_PARTIES, accountMerges, isDemoPayment } from '@/lib/accountNumbers';
import { categoryMerges } from '@/lib/categoryMerges';
import { getSettings, updateSettings } from '@/lib/settings';

import { db } from './client';
import { mergeAccounts } from './mutations';
import { accounts, categories, counterparties, ledgerEntries, transactions } from './schema';

function removeDemoData(at: string): void {
  db.transaction((tx) => {
    const demo = tx
      .select({ id: transactions.id, partyName: counterparties.name, direction: transactions.direction, amount: transactions.amount, sourceKey: transactions.source_key })
      .from(transactions)
      .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
      .where(isNull(transactions.deleted_at))
      .all()
      .filter(isDemoPayment)
      .map((row) => row.id);
    if (demo.length > 0) {
      tx.update(transactions).set({ deleted_at: at, dirty: 1, updated_at: at }).where(inArray(transactions.id, demo)).run();
      tx.update(ledgerEntries).set({ deleted_at: at, dirty: 1, updated_at: at })
        .where(and(inArray(ledgerEntries.transaction_id, demo), isNull(ledgerEntries.deleted_at))).run();
    }
    const used = (accountId: string) => tx.select({ id: transactions.id }).from(transactions)
      .where(and(isNull(transactions.deleted_at), or(eq(transactions.account_id, accountId), eq(transactions.to_account_id, accountId)))).limit(1).get();
    for (const account of tx.select().from(accounts).where(isNull(accounts.deleted_at)).all()) {
      const isDemo = DEMO_ACCOUNTS.some((d) => d.name === account.name && d.institution === account.institution && d.last4 === account.last4);
      if (isDemo && !used(account.id)) {
        tx.update(accounts).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(accounts.id, account.id)).run();
      }
    }
    for (const party of tx.select().from(counterparties).where(and(isNull(counterparties.deleted_at), inArray(counterparties.name, [...DEMO_PARTIES]))).all()) {
      const paid = tx.select({ id: transactions.id }).from(transactions).where(and(eq(transactions.counterparty_id, party.id), isNull(transactions.deleted_at))).limit(1).get();
      const owed = tx.select({ id: ledgerEntries.id }).from(ledgerEntries).where(and(eq(ledgerEntries.counterparty_id, party.id), isNull(ledgerEntries.deleted_at))).limit(1).get();
      if (!paid && !owed) tx.update(counterparties).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(counterparties.id, party.id)).run();
    }
  });
}

function mergeDuplicateAccounts(): number {
  const live = db.select().from(accounts).where(isNull(accounts.deleted_at)).all();
  const counts: Record<string, number> = {};
  for (const row of db.select({ a: transactions.account_id, b: transactions.to_account_id }).from(transactions).where(isNull(transactions.deleted_at)).all()) {
    for (const id of [row.a, row.b]) if (id) counts[id] = (counts[id] ?? 0) + 1;
  }
  const merges = accountMerges(live, counts);
  for (const [source, target] of merges) mergeAccounts(source, target);
  return merges.length;
}

/** Payments and payee rules move to the kept category; the copies are deleted. */
function mergeDuplicateCategories(at: string): number {
  const live = db.select().from(categories).where(isNull(categories.deleted_at)).all();
  const counts: Record<string, number> = {};
  for (const row of db.select({ id: transactions.category_id }).from(transactions).where(isNull(transactions.deleted_at)).all()) {
    if (row.id) counts[row.id] = (counts[row.id] ?? 0) + 1;
  }
  const merges = categoryMerges(live, counts);
  if (merges.length === 0) return 0;
  db.transaction((tx) => {
    for (const [source, target] of merges) {
      tx.update(transactions).set({ category_id: target, dirty: 1, updated_at: at }).where(eq(transactions.category_id, source)).run();
      tx.update(counterparties).set({ default_category_id: target, dirty: 1, updated_at: at }).where(eq(counterparties.default_category_id, source)).run();
      tx.update(categories).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(categories.id, source)).run();
    }
  });
  return merges.length;
}

/** Safe to call often: every step does nothing when there is nothing to fix. */
export async function cleanUpAccounts(): Promise<void> {
  const at = new Date().toISOString();
  if (!getSettings().demoCleanedAt) {
    removeDemoData(at);
    await updateSettings({ demoCleanedAt: at });
  }
  mergeDuplicateAccounts();
  mergeDuplicateCategories(at);
}
