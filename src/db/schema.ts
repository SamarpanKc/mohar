// Local SQLite schema. Mirrors supabase/migrations/20261023034310_init.sql:
// snake_case columns, text UUID ids made on the device, integer paisa,
// ISO UTC timestamps, soft deletes, and a local-only `dirty` flag for sync.
import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { newId } from './id';

export type AccountKind = 'bank' | 'wallet' | 'cash' | 'card';
export type TxnDirection = 'in' | 'out' | 'transfer';
export type TxnSource = 'manual' | 'sms' | 'notification' | 'import';
export type PaymentMethod = 'qr' | 'card' | 'transfer' | 'atm' | 'wallet' | 'cash';
export type PartyKind = 'person' | 'merchant' | 'employer' | 'other';
export type LedgerKind = 'lent' | 'borrowed' | 'repayment' | 'split' | 'adjustment';
/** People hues and category hues (spec §1). */
export type HueName = 'sky' | 'coral' | 'amber' | 'mint' | 'spark';

const nowIso = () => new Date().toISOString();

// Columns every synced table has.
const syncColumns = {
  id: text('id').primaryKey().$defaultFn(newId),
  updated_at: text('updated_at').notNull().$defaultFn(nowIso).$onUpdateFn(nowIso),
  deleted_at: text('deleted_at'),
  /** Local only: 1 when changed on this phone since the account's old copy, so that copy never replaces it (src/sync/local.ts). */
  dirty: integer('dirty').notNull().default(1),
};

export const accounts = sqliteTable('accounts', {
  ...syncColumns,
  name: text('name').notNull(),
  kind: text('kind').$type<AccountKind>().notNull(),
  institution: text('institution'),
  /** Matched against "A/C XXXX1234" in SMS; shown as "••1234". */
  last4: text('last4'),
  /** Other numbers of the same account (its cards), learned from merges and SMS. */
  aliases: text('aliases', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  /** The balance at balance_as_of (one you set); before every payment when null. */
  opening_balance: integer('opening_balance').notNull().default(0),
  balance_as_of: text('balance_as_of'),
});

export const counterparties = sqliteTable(
  'counterparties',
  {
    ...syncColumns,
    name: text('name').notNull(),
    kind: text('kind').$type<PartyKind>().notNull().default('other'),
    phone: text('phone'),
    /** JSON array of how this party appears in SMS text. */
    aliases: text('aliases', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
    /** Avatar colour for people. */
    hue: text('hue').$type<HueName>(),
    /** "Always file X as Food": new payments with this party get this category. */
    default_category_id: text('default_category_id'),
  },
  (t) => [index('counterparties_name_idx').on(t.name)],
);

export const categories = sqliteTable('categories', {
  ...syncColumns,
  name: text('name').notNull(),
  /** A Lucide icon name from spec §4. */
  icon: text('icon').notNull().default('CircleHelp'),
  hue: text('hue').$type<HueName>(),
  direction: text('direction').$type<TxnDirection>().notNull().default('out'),
  /** Lending and repayments are not spending. */
  excluded_from_spending: integer('excluded_from_spending', { mode: 'boolean' }).notNull().default(false),
});

export const transactions = sqliteTable(
  'transactions',
  {
    ...syncColumns,
    account_id: text('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    /** Transfers only. */
    to_account_id: text('to_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    direction: text('direction').$type<TxnDirection>().notNull(),
    /** Integer paisa, always > 0. */
    amount: integer('amount').notNull(),
    occurred_at: text('occurred_at').notNull(),
    counterparty_id: text('counterparty_id').references(() => counterparties.id, { onDelete: 'set null' }),
    category_id: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
    note: text('note'),
    source: text('source').$type<TxnSource>().notNull().default('manual'),
    /** Hash of the parsed fields for dedup. Never the message itself. */
    source_key: text('source_key'),
    balance_after: integer('balance_after'),
    /** Local-only hint of how this payment moved (QR, card, transfer, ATM, wallet, cash). */
    payment_method: text('payment_method').$type<PaymentMethod>(),
    /** Local-only Fonepay / QR merchant ID or POS terminal code parsed from the SMS. */
    merchant_code: text('merchant_code'),
    /** Local-only grouping key for SQL GROUP BY on the review queue. */
    review_key: text('review_key'),
    /** True when Mohar filed this silently at high confidence (payee default, transfer, or 3-hit rule). */
    auto_sorted: integer('auto_sorted', { mode: 'boolean' }).notNull().default(false),
    /** True when you chose to leave an old payment unsorted without guessing a category. */
    unsorted: integer('unsorted', { mode: 'boolean' }).notNull().default(false),
    needs_review: integer('needs_review', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    uniqueIndex('transactions_source_key_idx').on(t.source_key),
    index('transactions_occurred_at_idx').on(t.occurred_at),
    index('transactions_review_key_idx').on(t.needs_review, t.review_key),
  ],
);

/**
 * Synced learned category rules (QR merchant IDs and account+method+amount-band rules).
 * Suggestion at 1–2 hits; auto-files only once hits >= 3; one override resets hits to 0.
 */
export const categoryRules = sqliteTable(
  'category_rules',
  {
    ...syncColumns,
    key: text('key').notNull(),
    category_id: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
    hits: integer('hits').notNull().default(0),
    overrides: integer('overrides').notNull().default(0),
    last_used: text('last_used'),
  },
  // Not unique: two phones can learn one rule before they sync. Cleanup merges them.
  (t) => [index('category_rules_key_idx').on(t.key)],
);

/** amount > 0: they owe me more. amount < 0: I owe them more. */
export const ledgerEntries = sqliteTable(
  'ledger_entries',
  {
    ...syncColumns,
    counterparty_id: text('counterparty_id')
      .notNull()
      .references(() => counterparties.id, { onDelete: 'cascade' }),
    transaction_id: text('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
    amount: integer('amount').notNull(),
    kind: text('kind').$type<LedgerKind>().notNull(),
    occurred_at: text('occurred_at').notNull(),
    due_on: text('due_on'),
    note: text('note'),
  },
  (t) => [index('ledger_entries_counterparty_idx').on(t.counterparty_id)],
);

export type Account = typeof accounts.$inferSelect;
export type Counterparty = typeof counterparties.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
export type CategoryRule = typeof categoryRules.$inferSelect;

/** Local-only key/value settings (values are JSON). Not synced. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
});

/** From versions that synced: edits that differed from the account's. No longer written; kept so the table still exists. */
export const syncConflicts = sqliteTable('sync_conflicts', {
 id: text('id').primaryKey(), entity: text('entity').notNull(), record_id: text('record_id').notNull(),
 local_data: text('local_data').notNull(), remote_data: text('remote_data').notNull(),
 remote_revision: integer('remote_revision').notNull(), created_at: text('created_at').notNull(), resolved_at: text('resolved_at'),
});
