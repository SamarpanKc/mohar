import { and, desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';

import { db } from '@/db/client';
import { accounts, counterparties, ledgerEntries, transactions, type Counterparty, type LedgerKind } from '@/db/schema';
import { formatAccount } from '@/lib/accounts';

const entriesQuery = db
  .select({
    id: ledgerEntries.id,
    counterpartyId: ledgerEntries.counterparty_id,
    amount: ledgerEntries.amount,
    kind: ledgerEntries.kind,
    occurredAt: ledgerEntries.occurred_at,
    note: ledgerEntries.note,
    dueOn: ledgerEntries.due_on,
    transactionId: ledgerEntries.transaction_id,
    txnNote: transactions.note,
    txnPartyId: transactions.counterparty_id,
    accountName: accounts.name,
    accountKind: accounts.kind,
    accountLast4: accounts.last4,
  })
  .from(ledgerEntries)
  .leftJoin(transactions, eq(ledgerEntries.transaction_id, transactions.id))
  .leftJoin(accounts, eq(transactions.account_id, accounts.id))
  .where(isNull(ledgerEntries.deleted_at))
  .orderBy(desc(ledgerEntries.occurred_at));

const peopleQuery = db
  .select()
  .from(counterparties)
  .where(and(eq(counterparties.kind, 'person'), isNull(counterparties.deleted_at)));

export type LedgerRow = Awaited<typeof entriesQuery>[number] & { account: string | null };

export type PersonSummary = {
  person: Counterparty;
  /** > 0: they owe you. < 0: you owe them. Minor units. */
  balance: number;
  /** Newest first. */
  entries: LedgerRow[];
  /** When the balance was last zero (start of the current debt). */
  since: LedgerRow | null;
  /** The earliest "pay back by" day (YYYY-MM-DD) in the current debt, if one was set. */
  dueOn: string | null;
};

function withAccount(row: Awaited<typeof entriesQuery>[number]): LedgerRow {
  const account =
    row.accountName && row.accountKind
      ? formatAccount({ name: row.accountName, kind: row.accountKind, last4: row.accountLast4 })
      : null;
  return { ...row, account };
}

/** Everyone you have money with, and the balance with each. Live. */
export function usePeople(): { people: PersonSummary[]; loading: boolean } {
  const entries = useLiveQuery(entriesQuery);
  const people = useLiveQuery(peopleQuery);

  const byPerson = new Map<string, LedgerRow[]>();
  for (const row of entries.data) {
    const list = byPerson.get(row.counterpartyId) ?? [];
    list.push(withAccount(row));
    byPerson.set(row.counterpartyId, list);
  }

  const summaries = people.data.map((person) => {
    const list = byPerson.get(person.id) ?? [];
    const balance = list.reduce((sum, e) => sum + e.amount, 0);
    // Oldest entry of the current run of debt (after the last time it was settled).
    let running = 0;
    let since: LedgerRow | null = null;
    let dueOn: string | null = null;
    for (const e of [...list].reverse()) {
      if (running === 0) {
        since = e;
        dueOn = null;
      }
      if (e.dueOn && (!dueOn || e.dueOn < dueOn)) dueOn = e.dueOn;
      running += e.amount;
    }
    return { person, balance, entries: list, since: balance === 0 ? null : since, dueOn: balance === 0 ? null : dueOn };
  });

  // Biggest balances first, then the rest by name.
  summaries.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance) || a.person.name.localeCompare(b.person.name));
  return { people: summaries, loading: entries.updatedAt === undefined || people.updatedAt === undefined };
}

export function ledgerVerb(kind: LedgerKind, amount: number): 'lent' | 'borrowed' | 'paidBack' | 'youPaidBack' | 'split' | 'adjustment' {
  if (kind === 'lent') return 'lent';
  if (kind === 'borrowed') return 'borrowed';
  if (kind === 'split') return 'split';
  if (kind === 'repayment') return amount < 0 ? 'paidBack' : 'youPaidBack';
  return 'adjustment';
}
