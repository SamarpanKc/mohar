import { db } from '@/db/client';
import { counterparties, ledgerEntries, transactions, type Category, type PartyKind } from '@/db/schema';
import { ledgerForCategory } from '@/features/people/ledger';
import { track } from '@/lib/analytics';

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
  track('payment_added', {
    direction: entry.direction, party_kind: entry.party.partyKind, new_party: entry.party.kind === 'new',
    has_account: entry.accountId !== null, has_category: entry.category !== null,
  });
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

    // Lending, borrowing and paying back with a person also move the balance with them.
    // Other categories left out of spending (savings, shares) do not.
    const entryForCategory = partyKind === 'person' && entry.category ? ledgerForCategory(entry.category.name, entry.amount) : null;
    if (entryForCategory) {
      tx.insert(ledgerEntries)
        .values({
          counterparty_id: partyId,
          transaction_id: txn.id,
          amount: entryForCategory.amount,
          kind: entryForCategory.kind,
          occurred_at: occurredAt,
        })
        .run();
    }
    return txn.id;
  });
}
