// Keeps one card per real account. Runs on launch, after each sync and each SMS scan:
// - once: removes the demo data early dev builds added on their own (it synced, so
//   it came back on every install), matched exactly so nothing real is touched;
// - always: merges accounts that are one account (src/lib/accountNumbers.ts), and
//   categories that repeat a name (src/lib/categoryMerges.ts).
import { and, eq, inArray, isNull, or } from 'drizzle-orm';

import { normalizeInstitutionName } from '@/features/onboarding/parseSms';
import { canAutoFileRule, computeReviewKey, computeRuleKey, ruleMerges } from '@/features/review/keys';
import { DEMO_ACCOUNTS, DEMO_PARTIES, accountMerges, isDemoPayment } from '@/lib/accountNumbers';
import { categoryMerges } from '@/lib/categoryMerges';
import { getSettings, updateSettings } from '@/lib/settings';

import { db } from './client';
import { mergeAccounts } from './mutations';
import { accounts, categories, categoryRules, counterparties, ledgerEntries, transactions, type Transaction } from './schema';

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

/** Fixes accounts saved with raw SMS sender IDs ("Gbime" -> "Global IME") before merging duplicates. */
function normalizeAccountNames(at: string): number {
  const live = db.select().from(accounts).where(isNull(accounts.deleted_at)).all();
  let fixed = 0;
  for (const account of live) {
    if (account.kind === 'cash') continue;
    const cleanName = normalizeInstitutionName(account.name);
    const cleanInstitution = normalizeInstitutionName(account.institution);
    const nextName = cleanName ?? account.name;
    const nextInstitution = cleanInstitution ?? (account.institution === account.name && cleanName ? cleanName : account.institution);
    if (nextName !== account.name || nextInstitution !== account.institution) {
      db.update(accounts)
        .set({ name: nextName, institution: nextInstitution, dirty: 1, updated_at: at })
        .where(eq(accounts.id, account.id))
        .run();
      fixed += 1;
    }
  }
  return fixed;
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

/**
 * Two installs signed in to one account (Mohar and Mohar Dev) each save the same SMS, and
 * sync brings both copies here. Same account, way, amount and the exact millisecond the SMS
 * arrived is one message. The lowest id stays, so every phone keeps the same copy. Pasted
 * messages (no time of day), and copies with People entries, are left alone.
 */
function mergeSameSms(at: string): number {
  const rows = db.select().from(transactions)
    .where(and(isNull(transactions.deleted_at), eq(transactions.source, 'sms')))
    .all()
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const kept = new Map<string, Transaction>();
  const copies: [Transaction, Transaction][] = [];
  for (const row of rows) {
    const time = Date.parse(row.occurred_at);
    const account = row.account_id ?? row.to_account_id;
    if (!account || !Number.isFinite(time)) continue;
    const cameIn = row.direction === 'in' || !row.account_id;
    const key = [account, cameIn ? 'in' : 'out', row.amount, time].join('|');
    const keep = kept.get(key);
    if (!keep) { kept.set(key, row); continue; }
    if (keep.balance_after !== null && row.balance_after !== null && keep.balance_after !== row.balance_after) continue;
    copies.push([keep, row]);
  }
  if (copies.length === 0) return 0;
  db.transaction((tx) => {
    for (const [keep, copy] of copies) {
      const owed = tx.select({ id: ledgerEntries.id }).from(ledgerEntries)
        .where(and(eq(ledgerEntries.transaction_id, copy.id), isNull(ledgerEntries.deleted_at))).limit(1).get();
      if (owed) continue;
      const moved = copy.direction === 'transfer' && keep.direction !== 'transfer';
      tx.update(transactions).set({
        ...(moved ? { direction: 'transfer' as const, account_id: copy.account_id, to_account_id: copy.to_account_id } : {}),
        category_id: moved ? copy.category_id : keep.category_id ?? copy.category_id,
        counterparty_id: keep.counterparty_id ?? copy.counterparty_id,
        note: keep.note ?? copy.note,
        balance_after: keep.balance_after ?? copy.balance_after,
        needs_review: keep.needs_review && copy.needs_review,
        dirty: 1, updated_at: at,
      }).where(eq(transactions.id, keep.id)).run();
      tx.update(transactions).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(transactions.id, copy.id)).run();
    }
  });
  return copies.length;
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
      tx.update(categoryRules).set({ category_id: target, dirty: 1, updated_at: at }).where(eq(categoryRules.category_id, source)).run();
      tx.update(categories).set({ deleted_at: at, dirty: 1, updated_at: at }).where(eq(categories.id, source)).run();
    }
  });
  return merges.length;
}

/** One rule per key: copies learned on another phone, or left by an account merge, become one. */
function mergeDuplicateRules(at: string): number {
  const merges = ruleMerges(db.select().from(categoryRules).where(isNull(categoryRules.deleted_at)).all());
  if (merges.length === 0) return 0;
  db.transaction((tx) => {
    for (const { keep, drop } of merges) {
      tx.update(categoryRules)
        .set({ category_id: keep.category_id, hits: keep.hits, overrides: keep.overrides, last_used: keep.last_used, dirty: 1, updated_at: at })
        .where(eq(categoryRules.id, keep.id))
        .run();
      tx.update(categoryRules).set({ deleted_at: at, dirty: 1, updated_at: at }).where(inArray(categoryRules.id, drop)).run();
    }
  });
  return merges.length;
}

/**
 * Backfills `review_key` on older rows and silently files Tier 1 high-confidence
 * payments (transfers, known payee defaults, and 3-hit category rules).
 */
function prepareReviewQueue(at: string): void {
  const pending = db
    .select({
      id: transactions.id,
      direction: transactions.direction,
      amount: transactions.amount,
      accountId: transactions.account_id,
      toAccountId: transactions.to_account_id,
      partyId: transactions.counterparty_id,
      paymentMethod: transactions.payment_method,
      merchantCode: transactions.merchant_code,
      reviewKey: transactions.review_key,
      partyName: counterparties.name,
      partyDefaultCategoryId: counterparties.default_category_id,
    })
    .from(transactions)
    .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
    .where(and(isNull(transactions.deleted_at), eq(transactions.needs_review, true)))
    .all();
  if (pending.length === 0) return;

  const rulesByKey = new Map(
    db
      .select()
      .from(categoryRules)
      .where(isNull(categoryRules.deleted_at))
      .all()
      .map((r) => [r.key, r]),
  );

  db.transaction((tx) => {
    for (const row of pending) {
      if (row.direction === 'transfer') {
        tx.update(transactions)
          .set({ needs_review: false, auto_sorted: true, dirty: 1, updated_at: at })
          .where(eq(transactions.id, row.id))
          .run();
        continue;
      }
      const keyInput = {
        partyId: row.partyId,
        partyName: row.partyName,
        merchantCode: row.merchantCode,
        accountId: row.accountId ?? row.toAccountId,
        direction: row.direction,
        paymentMethod: row.paymentMethod,
        amount: row.amount,
      };
      const key = computeReviewKey(keyInput);
      const ruleKey = computeRuleKey(keyInput);
      const rule = ruleKey ? rulesByKey.get(ruleKey) : undefined;
      const autoCat = row.partyDefaultCategoryId ?? (rule && canAutoFileRule(rule) ? rule.category_id : null);
      if (autoCat) {
        tx.update(transactions)
          .set({
            // As in saveSms: what you taught beats the category guessed from the SMS.
            category_id: autoCat,
            review_key: key,
            needs_review: false,
            auto_sorted: true,
            dirty: 1,
            updated_at: at,
          })
          .where(eq(transactions.id, row.id))
          .run();
      } else if (row.reviewKey !== key) {
        tx.update(transactions).set({ review_key: key }).where(eq(transactions.id, row.id)).run();
      }
    }
  });
}

/** Safe to call often: every step does nothing when there is nothing to fix. */
export async function cleanUpAccounts(): Promise<void> {
  const at = new Date().toISOString();
  if (!getSettings().demoCleanedAt) {
    removeDemoData(at);
    await updateSettings({ demoCleanedAt: at });
  }
  normalizeAccountNames(at);
  mergeDuplicateAccounts();
  mergeSameSms(at);
  mergeDuplicateCategories(at);
  mergeDuplicateRules(at);
  prepareReviewQueue(at);
}
