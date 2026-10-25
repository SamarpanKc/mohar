// Every write the screens make, in one place. Edits mark rows dirty for sync;
// deletes are soft (AGENTS.md).
import { and, eq, isNull } from 'drizzle-orm';

import { db } from './client';
import { nameKey } from '@/lib/parties';

import { accounts, categories, counterparties, ledgerEntries, transactions, type AccountKind, type PartyKind, type TxnDirection } from './schema';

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

/**
 * You set a payment's category. The payee learns it: with no rule yet, new payments
 * to them get it ("always file"), and their other unsorted payments get it now.
 */
export function pickCategory(paymentId: string, partyId: string | null, categoryId: string): void {
  const at = nowIso();
  db.transaction((tx) => {
    tx.update(transactions).set({ category_id: categoryId, needs_review: false, dirty: 1, updated_at: at }).where(eq(transactions.id, paymentId)).run();
    if (!partyId) return;
    const party = tx.select().from(counterparties).where(eq(counterparties.id, partyId)).get();
    if (!party || party.default_category_id) return;
    tx.update(counterparties).set({ default_category_id: categoryId, dirty: 1, updated_at: at }).where(eq(counterparties.id, partyId)).run();
    tx.update(transactions)
      .set({ category_id: categoryId, dirty: 1, updated_at: at })
      .where(and(eq(transactions.counterparty_id, partyId), isNull(transactions.category_id), eq(transactions.needs_review, true), isNull(transactions.deleted_at)))
      .run();
  });
}

/**
 * You named a payment's payee. Renaming keeps the old spelling, so the next SMS
 * with it finds this payee; naming it like another payee joins the two.
 * A payment with no payee gets one (found or new).
 */
export function nameParty(paymentId: string, partyId: string | null, name: string): void {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return;
  const at = nowIso();
  db.transaction((tx) => {
    const live = tx.select().from(counterparties).where(isNull(counterparties.deleted_at)).all();
    const current = partyId ? live.find((p) => p.id === partyId) : undefined;
    const others = live.filter((p) => p.id !== partyId);
    const same = others.find((p) => [p.name, ...p.aliases].some((n) => nameKey(n) === nameKey(clean)));
    if (!current) {
      const party = same ?? tx.insert(counterparties).values({ name: clean, kind: 'other' }).returning().get();
      tx.update(transactions).set({ counterparty_id: party.id, dirty: 1, updated_at: at }).where(eq(transactions.id, paymentId)).run();
      return;
    }
    if (same) {
      // One payee under two names: everything moves to the one that already has this name.
      tx.update(transactions).set({ counterparty_id: same.id, dirty: 1, updated_at: at }).where(eq(transactions.counterparty_id, current.id)).run();
      tx.update(ledgerEntries).set({ counterparty_id: same.id, dirty: 1, updated_at: at }).where(eq(ledgerEntries.counterparty_id, current.id)).run();
      const aliases = [...same.aliases, current.name, ...current.aliases]
        .filter((n, i, all) => nameKey(n) !== nameKey(same.name) && all.findIndex((m) => nameKey(m) === nameKey(n)) === i);
      tx.update(counterparties).set({
        aliases,
        kind: same.kind === 'other' ? current.kind : same.kind,
        hue: same.hue ?? current.hue,
        default_category_id: same.default_category_id ?? current.default_category_id,
        dirty: 1, updated_at: at,
      }).where(eq(counterparties.id, same.id)).run();
      tx.update(counterparties).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(counterparties.id, current.id)).run();
      return;
    }
    if (nameKey(current.name) === nameKey(clean) && current.name === clean) return;
    const aliases = [...current.aliases, current.name]
      .filter((n, i, all) => nameKey(n) !== nameKey(clean) && all.findIndex((m) => nameKey(m) === nameKey(n)) === i);
    tx.update(counterparties).set({ name: clean, aliases, dirty: 1, updated_at: at }).where(eq(counterparties.id, current.id)).run();
  });
}

/** "This is a person" on or off: people show in People with a round avatar. */
export function setPartyKind(partyId: string, kind: PartyKind): void {
  const party = db.select().from(counterparties).where(eq(counterparties.id, partyId)).get();
  if (!party) return;
  db.update(counterparties)
    .set({
      kind,
      hue: kind === 'person' ? party.hue ?? PERSON_HUES[party.name.length % PERSON_HUES.length] : party.hue,
      dirty: 1, updated_at: nowIso(),
    })
    .where(eq(counterparties.id, partyId))
    .run();
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const categoryId = (tx: Tx, name: string) =>
  tx.select({ id: categories.id }).from(categories).where(and(eq(categories.name, name), isNull(categories.deleted_at))).get()?.id ?? null;

/** What the payment's person owes you now (> 0), leaving out this payment's own entries. */
export function owedFor(paymentId: string): number {
  const payment = db.select().from(transactions).where(eq(transactions.id, paymentId)).get();
  if (!payment?.counterparty_id) return 0;
  return db.select({ amount: ledgerEntries.amount, txn: ledgerEntries.transaction_id }).from(ledgerEntries)
    .where(and(eq(ledgerEntries.counterparty_id, payment.counterparty_id), isNull(ledgerEntries.deleted_at)))
    .all()
    .reduce((sum, e) => (e.txn === paymentId ? sum : sum + e.amount), 0);
}

/**
 * Turns one payment-linked People entry on or off. On: the entry (+ you lent,
 * − they paid back) and the matching category. Off: the entry goes and the payment
 * falls back to the payee's usual category.
 */
function linkLedger(paymentId: string, on: boolean, kind: 'lent' | 'repayment'): void {
  const at = nowIso();
  db.transaction((tx) => {
    const payment = tx.select().from(transactions).where(eq(transactions.id, paymentId)).get();
    if (!payment?.counterparty_id) return;
    const party = tx.select().from(counterparties).where(eq(counterparties.id, payment.counterparty_id)).get();
    const linked = and(eq(ledgerEntries.transaction_id, paymentId), eq(ledgerEntries.kind, kind), isNull(ledgerEntries.deleted_at));
    const existing = tx.select({ id: ledgerEntries.id }).from(ledgerEntries).where(linked).get();
    if (!on) {
      if (!existing) return;
      tx.update(ledgerEntries).set({ deleted_at: at, dirty: 1, updated_at: at }).where(linked).run();
      tx.update(transactions).set({ category_id: party?.default_category_id ?? null, dirty: 1, updated_at: at }).where(eq(transactions.id, paymentId)).run();
      return;
    }
    if (existing) return;
    // Paid back is capped at what they owe; the rest stays ordinary money in.
    const amount = kind === 'lent' ? payment.amount : Math.min(payment.amount, Math.max(0, owedFor(paymentId)));
    if (amount <= 0) return;
    tx.insert(ledgerEntries).values({
      counterparty_id: payment.counterparty_id, transaction_id: paymentId,
      amount: kind === 'lent' ? amount : -amount, kind, occurred_at: payment.occurred_at,
    }).run();
    tx.update(transactions).set({
      category_id: categoryId(tx, kind === 'lent' ? 'Lending' : 'Repayment received'),
      needs_review: false, dirty: 1, updated_at: at,
    }).where(eq(transactions.id, paymentId)).run();
    // Only people have a balance with you.
    if (party && party.kind !== 'person') {
      tx.update(counterparties).set({
        kind: 'person', hue: party.hue ?? PERSON_HUES[party.name.length % PERSON_HUES.length], dirty: 1, updated_at: at,
      }).where(eq(counterparties.id, party.id)).run();
    }
  });
}

/** "Lent to Ram": a money-out payment becomes money Ram owes you. */
export function setLent(paymentId: string, on: boolean): void {
  linkLedger(paymentId, on, 'lent');
}

/** "Ram paid you back": money in comes off what Ram owes, up to that amount. */
export function setRepaid(paymentId: string, on: boolean): void {
  linkLedger(paymentId, on, 'repayment');
}

export function addPerson(name: string): string {
  const clean = name.trim();
  const row = db
    .insert(counterparties)
    .values({ name: clean, kind: 'person', hue: PERSON_HUES[clean.length % PERSON_HUES.length] })
    .returning({ id: counterparties.id })
    .get();
  return row.id;
}

/** "I have Rs X here now": newer than every SMS so far, so it becomes the balance. */
export function setAccountBalance(id: string, balance: number, at = nowIso()): void {
  db.update(accounts)
    .set({ opening_balance: balance, balance_as_of: at, dirty: 1, updated_at: at })
    .where(eq(accounts.id, id))
    .run();
}

/**
 * Two rows that are one account (a card and its bank account): every payment moves
 * to `targetId`, which learns the other's numbers, and `sourceId` is deleted.
 * The target keeps its own balance; the newest anchor still wins.
 */
export function mergeAccounts(sourceId: string, targetId: string): void {
  if (sourceId === targetId) return;
  const at = nowIso();
  db.transaction((tx) => {
    const source = tx.select().from(accounts).where(eq(accounts.id, sourceId)).get();
    const target = tx.select().from(accounts).where(eq(accounts.id, targetId)).get();
    if (!source || !target) return;
    tx.update(transactions).set({ account_id: targetId, dirty: 1, updated_at: at }).where(eq(transactions.account_id, sourceId)).run();
    tx.update(transactions).set({ to_account_id: targetId, dirty: 1, updated_at: at }).where(eq(transactions.to_account_id, sourceId)).run();
    const last4 = target.last4 ?? source.last4;
    const numbers = [...target.aliases, ...source.aliases, ...(source.last4 ? [source.last4] : [])]
      .filter((n, i, all) => n !== last4 && all.indexOf(n) === i);
    // A balance you set on the merged account carries over when it is the newer one.
    const sourceNewer = source.balance_as_of && (!target.balance_as_of || Date.parse(source.balance_as_of) > Date.parse(target.balance_as_of));
    tx.update(accounts).set({
      aliases: numbers,
      last4,
      ...(sourceNewer ? { opening_balance: source.opening_balance, balance_as_of: source.balance_as_of } : {}),
      dirty: 1, updated_at: at,
    }).where(eq(accounts.id, targetId)).run();
    tx.update(accounts).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(accounts.id, sourceId)).run();
  });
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
