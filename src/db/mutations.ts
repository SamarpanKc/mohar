// Every write the screens make, in one place. Edits mark rows dirty for sync;
// deletes are soft (AGENTS.md).
import { and, eq, inArray, isNull, like, lt, ne, sql } from 'drizzle-orm';

import { db } from './client';
import { computeReviewKey, nextRuleOnHit, nextRuleOnOverride } from '@/features/review/keys';
import { recordDecisionMetric, recordOverrideMetric } from '@/features/review/metrics';
import { track } from '@/lib/analytics';
import { nameKey } from '@/lib/parties';
import { categoryNameFor, planLedger, type MoneyWay } from '@/features/people/ledger';

import {
  accounts,
  categories,
  categoryRules,
  counterparties,
  ledgerEntries,
  transactions,
  type AccountKind,
  type PartyKind,
  type TxnDirection,
} from './schema';

const nowIso = () => new Date().toISOString();

export type TransactionPatch = Partial<{
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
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

/**
 * Corrects what was read: the amount, when it happened, or both. People entries made by
 * this payment follow it: lent is the whole amount, paid back never more than was owed.
 */
export function correctPayment(id: string, patch: { amount?: number; occurred_at?: string }): void {
  if (patch.amount !== undefined && !(Number.isSafeInteger(patch.amount) && patch.amount > 0)) return;
  track('payment_corrected', { amount: patch.amount !== undefined, date: patch.occurred_at !== undefined });
  const at = nowIso();
  db.transaction((tx) => {
    const payment = tx.select().from(transactions).where(eq(transactions.id, id)).get();
    if (!payment) return;
    const amount = patch.amount ?? payment.amount;
    // Unnamed payments are grouped by size, so a new amount can mean a new group.
    const regroup = amount !== payment.amount && payment.review_key?.startsWith('band:');
    tx.update(transactions).set({
      amount,
      occurred_at: patch.occurred_at ?? payment.occurred_at,
      ...(regroup ? {
        review_key: computeReviewKey({
          accountId: payment.account_id ?? payment.to_account_id, direction: payment.direction, paymentMethod: payment.payment_method, amount,
        }),
      } : {}),
      dirty: 1, updated_at: at,
    }).where(eq(transactions.id, id)).run();

    const entries = tx.select().from(ledgerEntries)
      .where(and(eq(ledgerEntries.transaction_id, id), isNull(ledgerEntries.deleted_at))).all();
    // Made by "You gave / You got": work the entries out again for the new amount,
    // so an overpay still splits into paid back and a new loan.
    if (amount !== payment.amount && (entries.length > 1 || entries.some((e) => e.kind === 'borrowed'))) {
      const first = entries[0]!;
      const others = tx.select({ amount: ledgerEntries.amount, txn: ledgerEntries.transaction_id }).from(ledgerEntries)
        .where(and(eq(ledgerEntries.counterparty_id, first.counterparty_id), isNull(ledgerEntries.deleted_at))).all()
        .reduce((sum, e) => (e.txn === id ? sum : sum + e.amount), 0);
      const way: MoneyWay = entries.reduce((sum, e) => sum + e.amount, 0) > 0 ? 'gave' : 'got';
      tx.update(ledgerEntries).set({ deleted_at: at, dirty: 1, updated_at: at })
        .where(and(eq(ledgerEntries.transaction_id, id), isNull(ledgerEntries.deleted_at))).run();
      for (const planned of planLedger(way, amount, others)) {
        tx.insert(ledgerEntries).values({
          counterparty_id: first.counterparty_id, transaction_id: id, amount: planned.amount, kind: planned.kind,
          occurred_at: patch.occurred_at ?? first.occurred_at, due_on: first.due_on, note: first.note,
        }).run();
      }
      return;
    }
    for (const entry of entries) {
      let next = entry.amount;
      if (amount !== payment.amount && entry.kind === 'lent') next = amount;
      if (amount !== payment.amount && entry.kind === 'repayment') {
        const sign = entry.amount < 0 ? -1 : 1;
        const others = tx.select({ amount: ledgerEntries.amount, txn: ledgerEntries.transaction_id }).from(ledgerEntries)
          .where(and(eq(ledgerEntries.counterparty_id, entry.counterparty_id), isNull(ledgerEntries.deleted_at))).all()
          .reduce((sum, e) => (e.txn === id ? sum : sum + e.amount), 0);
        next = sign * Math.min(amount, Math.max(0, -sign * others));
      }
      tx.update(ledgerEntries)
        .set({
          amount: next, occurred_at: patch.occurred_at ?? entry.occurred_at,
          // Nothing was owed, so nothing was paid back.
          ...(next === 0 ? { amount: entry.amount, deleted_at: at } : {}),
          dirty: 1, updated_at: at,
        })
        .where(eq(ledgerEntries.id, entry.id)).run();
    }
  });
}

/** "Moved between my accounts" on or off. Money that came in goes back to being money in, not out. */
export function setTransfer(id: string, on: boolean): void {
  const payment = db.select().from(transactions).where(eq(transactions.id, id)).get();
  if (!payment) return;
  const cameIn = payment.direction === 'transfer' && !payment.account_id && payment.to_account_id;
  track('payment_transfer_set', { on });
  updateTransaction(id, on ? { direction: 'transfer' } : cameIn
    ? { direction: 'in', account_id: payment.to_account_id, to_account_id: null }
    : { direction: 'out', to_account_id: null });
}

/** Soft delete, together with any ledger entry it created. Returns what `restoreTransaction` needs. */
export function deleteTransaction(id: string): string {
  track('payment_deleted');
  const at = nowIso();
  db.transaction((tx) => {
    tx.update(transactions).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(transactions.id, id)).run();
    tx.update(ledgerEntries)
      .set({ deleted_at: at, dirty: 1, updated_at: at })
      .where(and(eq(ledgerEntries.transaction_id, id), isNull(ledgerEntries.deleted_at)))
      .run();
  });
  return at;
}

/** Undo for `deleteTransaction`: the payment, and only the People entries that went with it. */
export function restoreTransaction(id: string, deletedAt: string): void {
  track('payment_delete_undone');
  const at = nowIso();
  db.transaction((tx) => {
    tx.update(transactions).set({ deleted_at: null, dirty: 1, updated_at: at }).where(eq(transactions.id, id)).run();
    tx.update(ledgerEntries)
      .set({ deleted_at: null, dirty: 1, updated_at: at })
      .where(and(eq(ledgerEntries.transaction_id, id), eq(ledgerEntries.deleted_at, deletedAt)))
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

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const liveRule = (tx: Tx, key: string) =>
  tx.select().from(categoryRules).where(and(eq(categoryRules.key, key), isNull(categoryRules.deleted_at))).get();

/** One matching choice for a rule key: a hit, or an override when the rule said something else. */
function learnRule(tx: Tx, key: string, chosenId: string, at: string): { wasOverride: boolean; previousCategoryId: string | null } {
  const existing = liveRule(tx, key);
  const { wasOverride, ...next } = nextRuleOnHit(existing, chosenId);
  if (existing) {
    tx.update(categoryRules).set({ ...next, last_used: at, dirty: 1, updated_at: at }).where(eq(categoryRules.id, existing.id)).run();
  } else {
    tx.insert(categoryRules).values({ key, ...next, last_used: at }).run();
  }
  return { wasOverride, previousCategoryId: existing?.category_id ?? null };
}

/**
 * You set a payment's category. The payee learns it: new payments to them get it,
 * and their other unsorted payments clear review now. With no payee, the first choice
 * counts towards the rule for that kind of payment; changing a sorted payment to a
 * different category counts as an override on it.
 */
export function pickCategory(paymentId: string, partyId: string | null, categoryId: string): void {
  track('payment_category_picked', { has_party: partyId !== null });
  const at = nowIso();
  db.transaction((tx) => {
    const current = tx.select().from(transactions).where(eq(transactions.id, paymentId)).get();
    const wasSortedToOther = Boolean(current && !current.needs_review && current.category_id && current.category_id !== categoryId);

    tx.update(transactions)
      .set({ category_id: categoryId, needs_review: false, auto_sorted: false, unsorted: false, dirty: 1, updated_at: at })
      .where(eq(transactions.id, paymentId))
      .run();

    const ruleKey = current?.review_key && !current.review_key.startsWith('party:') ? current.review_key : null;
    const firstChoice = Boolean(current && (current.needs_review || !current.category_id));
    if (wasSortedToOther && ruleKey) {
      const rule = liveRule(tx, ruleKey);
      if (rule && rule.category_id === current?.category_id) {
        const demoted = nextRuleOnOverride(rule);
        tx.update(categoryRules)
          .set({ hits: demoted.hits, overrides: demoted.overrides, last_used: at, dirty: 1, updated_at: at })
          .where(eq(categoryRules.id, rule.id))
          .run();
      }
      recordOverrideMetric();
    } else if (wasSortedToOther) {
      recordOverrideMetric();
    } else if (firstChoice) {
      recordDecisionMetric(1, ruleKey ? learnRule(tx, ruleKey, categoryId, at).wasOverride : false);
    }

    if (!partyId) return;
    const party = tx.select().from(counterparties).where(eq(counterparties.id, partyId)).get();
    if (!party) return;
    if (!party.default_category_id || wasSortedToOther) {
      tx.update(counterparties)
        .set({ default_category_id: categoryId, dirty: 1, updated_at: at })
        .where(eq(counterparties.id, partyId))
        .run();
    }
    if (!party.default_category_id) {
      tx.update(transactions)
        .set({ category_id: categoryId, needs_review: false, dirty: 1, updated_at: at })
        .where(and(eq(transactions.counterparty_id, partyId), isNull(transactions.category_id), eq(transactions.needs_review, true), isNull(transactions.deleted_at)))
        .run();
    }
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
  track('payment_party_named', { new_name: partyId === null });
  const at = nowIso();
  db.transaction((tx) => {
    const live = tx.select().from(counterparties).where(isNull(counterparties.deleted_at)).all();
    const current = partyId ? live.find((p) => p.id === partyId) : undefined;
    const others = live.filter((p) => p.id !== partyId);
    const same = others.find((p) => [p.name, ...p.aliases].some((n) => nameKey(n) === nameKey(clean)));
    if (!current) {
      const party = same ?? tx.insert(counterparties).values({ name: clean, kind: 'other' }).returning().get();
      const payment = tx.select().from(transactions).where(eq(transactions.id, paymentId)).get();
      const nextKey = payment ? computeReviewKey({ partyId: party.id, direction: payment.direction, amount: payment.amount }) : undefined;
      tx.update(transactions)
        .set({ counterparty_id: party.id, ...(nextKey ? { review_key: nextKey } : {}), dirty: 1, updated_at: at })
        .where(eq(transactions.id, paymentId))
        .run();
      return;
    }
    if (same) {
      // One payee under two names: everything moves to the one that already has this name.
      tx.update(transactions)
        .set({ counterparty_id: same.id, review_key: `party:${same.id}:out`, dirty: 1, updated_at: at })
        .where(and(eq(transactions.counterparty_id, current.id), ne(transactions.direction, 'in')))
        .run();
      tx.update(transactions)
        .set({ counterparty_id: same.id, review_key: `party:${same.id}:in`, dirty: 1, updated_at: at })
        .where(and(eq(transactions.counterparty_id, current.id), eq(transactions.direction, 'in')))
        .run();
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
  track('party_kind_changed', { kind });
  db.update(counterparties)
    .set({
      kind,
      hue: kind === 'person' ? party.hue ?? PERSON_HUES[party.name.length % PERSON_HUES.length] : party.hue,
      dirty: 1, updated_at: nowIso(),
    })
    .where(eq(counterparties.id, partyId))
    .run();
}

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
  track('payment_lent_set', { on });
  linkLedger(paymentId, on, 'lent');
}

/** "Ram paid you back": money in comes off what Ram owes, up to that amount. */
export function setRepaid(paymentId: string, on: boolean): void {
  track('payment_repaid_set', { on });
  linkLedger(paymentId, on, 'repayment');
}

export function addPerson(name: string): string {
  track('person_added');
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
  track('account_balance_set');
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
  track('accounts_merged');
  const at = nowIso();
  db.transaction((tx) => {
    const source = tx.select().from(accounts).where(eq(accounts.id, sourceId)).get();
    const target = tx.select().from(accounts).where(eq(accounts.id, targetId)).get();
    if (!source || !target) return;
    tx.update(transactions).set({ account_id: targetId, dirty: 1, updated_at: at }).where(eq(transactions.account_id, sourceId)).run();
    tx.update(transactions).set({ to_account_id: targetId, dirty: 1, updated_at: at }).where(eq(transactions.to_account_id, sourceId)).run();
    // Keys of unnamed payments hold the account id; rules that now share a key merge in cleanup.
    const oldPrefix = `band:${sourceId}:`;
    const newPrefix = `band:${targetId}:`;
    tx.update(transactions)
      .set({ review_key: sql`replace(${transactions.review_key}, ${oldPrefix}, ${newPrefix})` })
      .where(like(transactions.review_key, `${oldPrefix}%`))
      .run();
    tx.update(categoryRules)
      .set({ key: sql`replace(${categoryRules.key}, ${oldPrefix}, ${newPrefix})`, dirty: 1, updated_at: at })
      .where(like(categoryRules.key, `${oldPrefix}%`))
      .run();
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

/**
 * Takes an account off Accounts and the pickers. Its payments are not touched: they stay
 * on the timeline with its name, and transfers keep counting in the other account.
 * Cash always stays, because ATM withdrawals go into it. Undo with `restoreAccount`.
 */
export function removeAccount(id: string): void {
  track('account_removed');
  const at = nowIso();
  db.update(accounts)
    .set({ deleted_at: at, dirty: 1, updated_at: at })
    .where(and(eq(accounts.id, id), ne(accounts.kind, 'cash'), isNull(accounts.deleted_at)))
    .run();
}

/** Undo for `removeAccount`. */
export function restoreAccount(id: string): void {
  track('account_remove_undone');
  db.update(accounts).set({ deleted_at: null, dirty: 1, updated_at: nowIso() }).where(eq(accounts.id, id)).run();
}

export function addAccount(input: { name: string; kind: AccountKind; last4: string | null }): string {
  track('account_added', { kind: input.kind, has_number: Boolean(input.last4) });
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
/** What someone owes you now (> 0) or you owe them (< 0), inside a write. */
function balanceWith(tx: Tx, counterpartyId: string): number {
  return tx.select({ amount: ledgerEntries.amount }).from(ledgerEntries)
    .where(and(eq(ledgerEntries.counterparty_id, counterpartyId), isNull(ledgerEntries.deleted_at))).all()
    .reduce((sum, e) => sum + e.amount, 0);
}

export type PersonMoney = {
  /** An existing person, or a name typed in the picker, added on save. */
  person: { id: string } | { name: string };
  way: MoneyWay;
  /** Minor units, > 0. */
  amount: number;
  /** The account the money left or went into. Null with `noteOnly` false: a payment with no account. */
  accountId: string | null;
  /** "Just keep a note": no money moved through your accounts, so no payment. */
  noteOnly: boolean;
  occurredAt?: string;
  note?: string | null;
  /** "Pay back by", a YYYY-MM-DD day. */
  dueOn?: string | null;
};

/**
 * "You gave" / "You got" with a person. Pays off what is owed the other way first,
 * the rest is a new loan; with an account it is also a payment (left out of spending).
 * Returns the person's id and the payment's id when there is one.
 */
export function addPersonMoney(input: PersonMoney, via: 'add' | 'settle_up' = 'add'): { personId: string; transactionId: string | null } {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new RangeError('Amount must be positive minor units');
  track('person_money_added', {
    way: input.way, via, new_person: !('id' in input.person), note_only: Boolean(input.noteOnly),
    has_account: input.accountId !== null, has_due_date: Boolean(input.dueOn), has_note: Boolean(input.note),
  });
  const at = nowIso();
  const occurredAt = input.occurredAt ?? at;
  return db.transaction((tx) => {
    let personId: string;
    if ('id' in input.person) {
      personId = input.person.id;
    } else {
      const name = input.person.name.trim();
      personId = tx.insert(counterparties)
        .values({ name, kind: 'person', hue: PERSON_HUES[name.length % PERSON_HUES.length] })
        .returning({ id: counterparties.id }).get().id;
    }
    const planned = planLedger(input.way, input.amount, balanceWith(tx, personId));
    let transactionId: string | null = null;
    if (!input.noteOnly) {
      transactionId = tx.insert(transactions).values({
        direction: input.way === 'gave' ? 'out' : 'in',
        amount: input.amount,
        occurred_at: occurredAt,
        counterparty_id: personId,
        category_id: categoryId(tx, categoryNameFor(input.way, planned)),
        account_id: input.accountId,
        note: input.note ?? null,
        source: 'manual',
      }).returning({ id: transactions.id }).get().id;
    }
    for (const entry of planned) {
      tx.insert(ledgerEntries).values({
        counterparty_id: personId,
        transaction_id: transactionId,
        amount: entry.amount,
        kind: entry.kind,
        occurred_at: occurredAt,
        // A pay-back day belongs to the new loan, not to paying back.
        due_on: entry.kind === 'repayment' ? null : input.dueOn ?? null,
        note: input.note ?? null,
      }).run();
    }
    return { personId, transactionId };
  });
}

/** Settle all or part of what is owed, through `accountId`. Returns the payment's id. */
export function settleUp(input: { counterpartyId: string; balance: number; accountId: string | null; amount?: number }): string | null {
  const amount = Math.min(input.amount ?? Math.abs(input.balance), Math.abs(input.balance));
  if (amount <= 0) return null;
  return addPersonMoney({
    person: { id: input.counterpartyId },
    way: input.balance > 0 ? 'got' : 'gave',
    amount,
    accountId: input.accountId,
    noteOnly: false,
  }, 'settle_up').transactionId;
}

/**
 * Takes one People entry off. One made with a payment takes the payment with it
 * (and the other half of an overpay); a note-only entry goes on its own.
 */
export function deletePeopleEntry(entryId: string): void {
  const entry = db.select().from(ledgerEntries).where(eq(ledgerEntries.id, entryId)).get();
  if (!entry || entry.deleted_at) return;
  track('people_entry_deleted', { with_payment: Boolean(entry.transaction_id) });
  if (entry.transaction_id) {
    deleteTransaction(entry.transaction_id);
    return;
  }
  const at = nowIso();
  db.update(ledgerEntries).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(ledgerEntries.id, entryId)).run();
}

/** Changes a note-only entry: its amount (same direction), day and note. */
export function updatePeopleEntry(entryId: string, patch: { amount?: number; occurred_at?: string; note?: string | null }): void {
  const entry = db.select().from(ledgerEntries).where(eq(ledgerEntries.id, entryId)).get();
  if (!entry || entry.deleted_at) return;
  if (patch.amount !== undefined && !(Number.isSafeInteger(patch.amount) && patch.amount > 0)) return;
  track('people_entry_edited', { amount: patch.amount !== undefined, date: patch.occurred_at !== undefined, note: patch.note !== undefined });
  const at = nowIso();
  db.update(ledgerEntries).set({
    ...(patch.amount !== undefined ? { amount: Math.sign(entry.amount) * patch.amount } : {}),
    ...(patch.occurred_at !== undefined ? { occurred_at: patch.occurred_at } : {}),
    ...(patch.note !== undefined ? { note: patch.note } : {}),
    dirty: 1, updated_at: at,
  }).where(eq(ledgerEntries.id, entryId)).run();
}

export type UndoSnapshot = {
  count: number;
  targetLabel: string;
  rows: {
    id: string;
    categoryId: string | null;
    needsReview: boolean;
    autoSorted: boolean;
    unsorted: boolean;
    /** Who it was linked to, when this batch named it. */
    link?: { counterpartyId: string | null; reviewKey: string | null };
  }[];
  /** The payee this batch created; Undo removes it again if nothing else uses it. */
  partyCreatedId?: string | null;
  partyPrev?: { id: string; defaultCategoryId: string | null; kind: PartyKind; hue: typeof counterparties.$inferSelect.hue };
  /** The rule this batch taught, and what it suggested before. */
  ruleKey?: string | null;
  rulePrevCategoryId?: string | null;
  ledgerIdsCreated: string[];
  /** False when nothing was categorised, so undoing it is not an override. */
  decision: boolean;
};

export type BatchChoice =
  | { kind: 'category'; categoryId: string; categoryName: string }
  | { kind: 'person'; action: 'lent' | 'repaid' | 'gift' | 'family'; label: string };

/**
 * Atomically sorts a batch of payments: updates every row, teaches the payee or
 * updates `category_rules` (hits/overrides), and returns an exact snapshot for Undo.
 * `teach: false` for part of a split group: those payments say nothing about the rest.
 */
export function sortReviewBatch(input: {
  paymentIds: readonly string[];
  choice: BatchChoice;
  partyId?: string | null;
  ruleKey?: string | null;
  teach?: boolean;
}): UndoSnapshot | null {
  if (input.paymentIds.length === 0) return null;
  track('review_batch_sorted', {
    count: input.paymentIds.length,
    choice: input.choice.kind === 'person' ? input.choice.action : 'category',
  });
  const teach = input.teach ?? true;
  const at = nowIso();

  return db.transaction((tx) => {
    const existingRows = tx
      .select()
      .from(transactions)
      .where(and(inArray(transactions.id, [...input.paymentIds]), isNull(transactions.deleted_at)))
      .all();
    if (existingRows.length === 0) return null;

    const snapshotRows = existingRows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      needsReview: r.needs_review,
      autoSorted: r.auto_sorted,
      unsorted: r.unsorted,
    }));

    const party = input.partyId ? tx.select().from(counterparties).where(eq(counterparties.id, input.partyId)).get() : undefined;
    const partyPrev = party
      ? { id: party.id, defaultCategoryId: party.default_category_id, kind: party.kind, hue: party.hue }
      : undefined;

    const ledgerIdsCreated: string[] = [];
    let resolvedCategoryId: string | null = null;
    let targetLabel = '';

    if (input.choice.kind === 'category') {
      resolvedCategoryId = input.choice.categoryId;
      targetLabel = input.choice.categoryName;
    } else {
      targetLabel = input.choice.label;
      const action = input.choice.action;
      if (action === 'gift') {
        const dir = existingRows[0].direction === 'in' ? 'in' : 'out';
        resolvedCategoryId = categoryId(tx, dir === 'in' ? 'Gifts received' : 'Gifts & donations');
      } else if (action === 'family') {
        resolvedCategoryId = categoryId(tx, 'Family support');
      } else if (action === 'lent' || action === 'repaid') {
        const moneyIn = existingRows[0].direction === 'in';
        resolvedCategoryId = categoryId(tx, action === 'lent' ? 'Lending' : moneyIn ? 'Repayment received' : 'Repayment paid');
        if (party) {
          if (party.kind !== 'person') {
            tx.update(counterparties)
              .set({
                kind: 'person',
                hue: party.hue ?? PERSON_HUES[party.name.length % PERSON_HUES.length],
                dirty: 1,
                updated_at: at,
              })
              .where(eq(counterparties.id, party.id))
              .run();
          }
          // Paid back is capped at what is owed (as in linkLedger), so it never turns into a new debt.
          const balance = tx.select({ amount: ledgerEntries.amount }).from(ledgerEntries)
            .where(and(eq(ledgerEntries.counterparty_id, party.id), isNull(ledgerEntries.deleted_at)))
            .all()
            .reduce((sum, e) => sum + e.amount, 0);
          let owed = Math.max(0, moneyIn ? balance : -balance);
          for (const row of existingRows) {
            const amount = action === 'lent' ? row.amount : Math.min(row.amount, owed);
            if (amount <= 0) continue;
            if (action === 'repaid') owed -= amount;
            const entry = tx
              .insert(ledgerEntries)
              .values({
                counterparty_id: party.id,
                transaction_id: row.id,
                amount: action === 'repaid' && moneyIn ? -amount : amount,
                kind: action === 'lent' ? 'lent' : 'repayment',
                occurred_at: row.occurred_at,
              })
              .returning({ id: ledgerEntries.id })
              .get();
            ledgerIdsCreated.push(entry.id);
          }
        }
      }
    }

    tx.update(transactions)
      .set({
        category_id: resolvedCategoryId,
        needs_review: false,
        auto_sorted: false,
        unsorted: false,
        dirty: 1,
        updated_at: at,
      })
      .where(inArray(transactions.id, existingRows.map((r) => r.id)))
      .run();

    // Only ordinary category choices become permanent payee defaults (lending is one-off).
    if (teach && party && input.choice.kind === 'category' && resolvedCategoryId) {
      tx.update(counterparties)
        .set({ default_category_id: resolvedCategoryId, dirty: 1, updated_at: at })
        .where(eq(counterparties.id, party.id))
        .run();
    }

    let wasOverride = false;
    let rulePrevCategoryId: string | null = null;
    const ruleKey = teach && input.choice.kind === 'category' ? input.ruleKey : null;
    if (ruleKey && resolvedCategoryId) {
      const learned = learnRule(tx, ruleKey, resolvedCategoryId, at);
      wasOverride = learned.wasOverride;
      rulePrevCategoryId = learned.previousCategoryId;
    }

    recordDecisionMetric(existingRows.length, wasOverride);

    return {
      count: existingRows.length,
      targetLabel,
      rows: snapshotRows,
      partyPrev,
      ruleKey,
      rulePrevCategoryId,
      ledgerIdsCreated,
      decision: true,
    };
  });
}

/** Restores every row from a batch, removes created ledger entries, and demotes the rule as an override. */
export function undoReviewBatch(snapshot: UndoSnapshot): void {
  track('review_batch_undone', { count: snapshot.count });
  const at = nowIso();
  db.transaction((tx) => {
    for (const prev of snapshot.rows) {
      tx.update(transactions)
        .set({
          category_id: prev.categoryId,
          needs_review: prev.needsReview,
          auto_sorted: prev.autoSorted,
          unsorted: prev.unsorted,
          ...(prev.link ? { counterparty_id: prev.link.counterpartyId, review_key: prev.link.reviewKey } : {}),
          dirty: 1,
          updated_at: at,
        })
        .where(eq(transactions.id, prev.id))
        .run();
    }
    if (snapshot.ledgerIdsCreated.length > 0) {
      tx.update(ledgerEntries)
        .set({ deleted_at: at, dirty: 1, updated_at: at })
        .where(inArray(ledgerEntries.id, snapshot.ledgerIdsCreated))
        .run();
    }
    if (snapshot.partyCreatedId) {
      const id = snapshot.partyCreatedId;
      const used =
        tx.select({ id: transactions.id }).from(transactions).where(and(eq(transactions.counterparty_id, id), isNull(transactions.deleted_at))).get() ??
        tx.select({ id: ledgerEntries.id }).from(ledgerEntries).where(and(eq(ledgerEntries.counterparty_id, id), isNull(ledgerEntries.deleted_at))).get();
      if (!used) tx.update(counterparties).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(counterparties.id, id)).run();
    }
    if (snapshot.partyPrev) {
      tx.update(counterparties)
        .set({
          default_category_id: snapshot.partyPrev.defaultCategoryId,
          kind: snapshot.partyPrev.kind,
          hue: snapshot.partyPrev.hue,
          dirty: 1,
          updated_at: at,
        })
        .where(eq(counterparties.id, snapshot.partyPrev.id))
        .run();
    }
    if (snapshot.ruleKey) {
      const rule = liveRule(tx, snapshot.ruleKey);
      if (rule) {
        const demoted = nextRuleOnOverride(rule);
        tx.update(categoryRules)
          .set({
            category_id: snapshot.rulePrevCategoryId ?? null,
            hits: demoted.hits,
            overrides: demoted.overrides,
            last_used: at,
            dirty: 1,
            updated_at: at,
          })
          .where(eq(categoryRules.id, rule.id))
          .run();
      }
    }
    if (snapshot.decision) recordOverrideMetric(snapshot.rows.length);
  });
}

/**
 * Gives every payment in a batch the same payee, in one step that Undo can reverse.
 * They stay in the queue, now grouped under that name.
 */
export function nameReviewBatch(paymentIds: readonly string[], name: string): UndoSnapshot | null {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean || paymentIds.length === 0) return null;
  track('review_batch_named', { count: paymentIds.length });
  const at = nowIso();
  return db.transaction((tx) => {
    const found = tx
      .select()
      .from(transactions)
      .where(and(inArray(transactions.id, [...paymentIds]), isNull(transactions.deleted_at)))
      .all();
    if (found.length === 0) return null;
    const same = tx.select().from(counterparties).where(isNull(counterparties.deleted_at)).all()
      .find((p) => [p.name, ...p.aliases].some((n) => nameKey(n) === nameKey(clean)));
    const party = same ?? tx.insert(counterparties).values({ name: clean, kind: 'other' }).returning().get();
    for (const row of found) {
      tx.update(transactions)
        .set({
          counterparty_id: party.id,
          review_key: computeReviewKey({ partyId: party.id, direction: row.direction, amount: row.amount }),
          dirty: 1,
          updated_at: at,
        })
        .where(eq(transactions.id, row.id))
        .run();
    }
    return {
      count: found.length,
      targetLabel: party.name,
      rows: found.map((r) => ({
        id: r.id,
        categoryId: r.category_id,
        needsReview: r.needs_review,
        autoSorted: r.auto_sorted,
        unsorted: r.unsorted,
        link: { counterpartyId: r.counterparty_id, reviewKey: r.review_key },
      })),
      partyCreatedId: same ? null : party.id,
      ledgerIdsCreated: [],
      decision: false,
    };
  });
}

/**
 * Leaves unreviewed payments older than `cutoff` unsorted (`needs_review: false`,
 * `unsorted: true`) without guessing a category, so spending and balance totals stay unchanged.
 */
export function leaveOlderUnsorted(cutoff: Date, label = 'Unsorted'): UndoSnapshot | null {
  track('review_older_left_unsorted');
  const at = nowIso();
  const cutoffIso = cutoff.toISOString();
  return db.transaction((tx) => {
    const oldRows = tx
      .select()
      .from(transactions)
      .where(
        and(
          isNull(transactions.deleted_at),
          eq(transactions.needs_review, true),
          ne(transactions.direction, 'transfer'),
          lt(transactions.occurred_at, cutoffIso),
        ),
      )
      .all();
    if (oldRows.length === 0) return null;

    const snapshotRows = oldRows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      needsReview: r.needs_review,
      autoSorted: r.auto_sorted,
      unsorted: r.unsorted,
    }));

    tx.update(transactions)
      .set({ needs_review: false, unsorted: true, dirty: 1, updated_at: at })
      .where(inArray(transactions.id, oldRows.map((r) => r.id)))
      .run();

    return {
      count: oldRows.length,
      targetLabel: label,
      rows: snapshotRows,
      ledgerIdsCreated: [],
      decision: false,
    };
  });
}
