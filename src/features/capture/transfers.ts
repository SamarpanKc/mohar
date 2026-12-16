// Applies findTransfers to the database after each scan, and once over every SMS
// payment after this update, so totals saved before the rules existed are fixed too.
import { and, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import { accounts, counterparties, transactions } from '@/db/schema';
import { currentCurrency } from '@/lib/money';
import { getSettings, updateSettings } from '@/lib/settings';

import { findTransfers, type TransferFix } from './findTransfers';

/** Largest transfer fee still read as a fee, in whole units of the currency. */
const MAX_FEE = 15;

export async function reconcileTransfers(): Promise<TransferFix[]> {
  const settings = getSettings();
  const all = !settings.transfersCheckedAt;
  const rows = db
    .select({
      id: transactions.id,
      accountId: transactions.account_id,
      toAccountId: transactions.to_account_id,
      direction: transactions.direction,
      amount: transactions.amount,
      occurredAt: transactions.occurred_at,
      partyName: counterparties.name,
      source: transactions.source,
      needsReview: transactions.needs_review,
    })
    .from(transactions)
    .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
    .where(and(isNull(transactions.deleted_at), inArray(transactions.source, ['sms', 'import'])))
    .all()
    .map((row) => ({ ...row, at: Date.parse(row.occurredAt) }))
    .filter((row) => Number.isFinite(row.at));
  const list = db.select().from(accounts).where(isNull(accounts.deleted_at)).all();
  const fixes = findTransfers(rows, list, settings.name, { all, maxFee: MAX_FEE * 10 ** currentCurrency().exponent });
  if (fixes.length > 0) {
    const at = new Date().toISOString();
    db.transaction((tx) => {
      for (const fix of fixes) {
        tx.update(transactions)
          .set({
            direction: 'transfer',
            account_id: fix.accountId,
            to_account_id: fix.toAccountId,
            needs_review: false,
            auto_sorted: true,
            dirty: 1,
            updated_at: at,
          })
          .where(eq(transactions.id, fix.id))
          .run();
      }
    });
  }
  if (all) await updateSettings({ transfersCheckedAt: new Date().toISOString() });
  return fixes;
}
