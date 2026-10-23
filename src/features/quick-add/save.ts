import { db } from '@/db/client';
import { counterparties, ledgerEntries, transactions, type Category, type PartyKind } from '@/db/schema';

/** A party picked in Quick add: an existing row, or one typed in the picker, created on save. */
export type PartyChoice =
  | { kind: 'existing'; id: string; name: string; partyKind: PartyKind }
  | { kind: 'new'; name: string; partyKind: 'merchant' | 'person' };

export type QuickAddEntry = {
  direction: 'in' | 'out';
  amount: number;
  party: PartyChoice;
  accountId: string | null;
  category: Category | null;
};

const PERSON_HUES = ['sky', 'coral', 'amber', 'mint'] as const;

/**
 * Writes the payment to SQLite in one transaction (expo-sqlite transactions are
 * synchronous). Returns the new transaction id.
 */
export function saveQuickAdd(entry: QuickAddEntry, now: Date = new Date()): string {
  if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0) {
    throw new RangeError('Amount must be positive integer paisa');
  }
  const occurredAt = now.toISOString();

  return db.transaction((tx) => {
    let partyId: string;
    let partyKind: PartyKind;
    if (entry.party.kind === 'existing') {
      partyId = entry.party.id;
      partyKind = entry.party.partyKind;
    } else {
      const name = entry.party.name.trim();
      const hue = entry.party.partyKind === 'person' ? PERSON_HUES[name.length % PERSON_HUES.length] : null;
      const row = tx
        .insert(counterparties)
        .values({ name, kind: entry.party.partyKind, hue })
        .returning({ id: counterparties.id })
        .get();
      partyId = row.id;
      partyKind = entry.party.partyKind;
    }

    const txn = tx
      .insert(transactions)
      .values({
        direction: entry.direction,
        amount: entry.amount,
        occurred_at: occurredAt,
        counterparty_id: partyId,
        category_id: entry.category?.id ?? null,
        account_id: entry.accountId,
        source: 'manual',
        dirty: 1,
      })
      .returning({ id: transactions.id })
      .get();

    // Money lent to or paid back by a person also moves the balance with them.
    if (partyKind === 'person' && entry.category?.excluded_from_spending) {
      const lent = entry.direction === 'out';
      tx.insert(ledgerEntries)
        .values({
          counterparty_id: partyId,
          transaction_id: txn.id,
          amount: lent ? entry.amount : -entry.amount,
          kind: lent ? 'lent' : 'repayment',
          occurred_at: occurredAt,
        })
        .run();
    }
    return txn.id;
  });
}
