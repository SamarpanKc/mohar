import { and, count, eq, inArray, isNull, max, or, sql } from 'drizzle-orm';
import * as Crypto from 'expo-crypto';
import { db } from '@/db/client';
import { accounts, categories, categoryRules, counterparties, transactions, type Account, type Counterparty, type PartyKind } from '@/db/schema';
import { canAutoFileRule, computeReviewKey, computeRuleKey } from '@/features/review/keys';
import { recordSmsMetric } from '@/features/review/metrics';
import { numbersMatch } from '@/lib/accountNumbers';
import { findInIndex, indexParties, withAlias, type PartyIndex } from '@/lib/parties';
import type { SmsMessage } from '@/lib/smsReader';
import type { ParsedSms } from './parseSms';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** True once any payment exists, so a currency switch would not relabel your entries. */
export function hasPayments(): boolean {
  return db.select({ id: transactions.id }).from(transactions).where(isNull(transactions.deleted_at)).limit(1).get() !== undefined;
}

/**
 * The account an SMS is about, so one bank account doesn't split into several:
 * - its number, or a card number learned earlier (aliases), matches;
 * - a debit card SMS, or one with no number, belongs to your only account at that bank
 *   (and the card number is remembered);
 * - an account number fills in your only account at that bank that has none yet.
 * Credit cards are kept apart from bank accounts. Otherwise a new account is made.
 */
export function accountFor(tx: Tx, parsed: ParsedSms): Account {
  const isCard = parsed.accountKind === 'card';
  const candidates = tx.select().from(accounts).where(and(eq(accounts.institution, parsed.institution), isNull(accounts.deleted_at))).all()
    .filter((account) => (account.kind === 'card') === isCard);
  const last4 = parsed.last4;
  if (last4) {
    // Masks differ by bank and message ("…345", "…2345"); matching tails are one account.
    const exact = candidates.find((account) => numbersMatch(account.last4, last4) || account.aliases.some((n) => numbersMatch(n, last4)));
    if (exact) return exact;
  }
  // With two accounts here, an SMS with no number goes to one shared account, not a new one each time.
  const unnumbered = last4 ? undefined : candidates.find((account) => !account.last4 && account.aliases.length === 0);
  if (unnumbered) return unnumbered;
  const only = candidates.length === 1 ? candidates[0] : undefined;
  if (only && (!last4 || parsed.numberKind === 'card')) {
    if (last4 && !isCard) {
      tx.update(accounts).set({ aliases: [...only.aliases, last4], dirty: 1 }).where(eq(accounts.id, only.id)).run();
    }
    return only;
  }
  if (only && parsed.numberKind === 'account' && !only.last4) {
    return tx.update(accounts).set({ last4, dirty: 1 }).where(eq(accounts.id, only.id)).returning().get();
  }
  // A card number seen first is kept as an alias, so the account number can fill in later.
  const cardFirst = parsed.numberKind === 'card' && !isCard;
  return tx.insert(accounts).values({
    name: parsed.institution, institution: parsed.institution, kind: parsed.accountKind,
    last4: cardFirst ? null : last4, aliases: cardFirst && last4 ? [last4] : [],
  }).returning().get();
}

const PERSON_HUES = ['sky', 'coral', 'amber', 'mint'] as const;

let cached: { stamp: string; index: PartyIndex<Counterparty> } | null = null;
/**
 * Every live payee, indexed by name key. Re-read only when payees changed (a new
 * row, or any edit or delete, which moves updated_at), checked with one aggregate.
 */
function partyIndex(tx: Tx): PartyIndex<Counterparty> {
  const now = tx.select({ rows: count(), latest: max(counterparties.updated_at) }).from(counterparties).get();
  const stamp = `${now?.rows ?? 0}|${now?.latest ?? ''}`;
  if (cached?.stamp !== stamp) {
    cached = { stamp, index: indexParties(tx.select().from(counterparties).where(isNull(counterparties.deleted_at)).all()) };
  }
  return cached.index;
}

/**
 * The shop or person named in an SMS: an existing one under any spelling seen
 * before (the new spelling is remembered), else a new one. A guess only fills in
 * a party still marked 'other'; a kind you chose is kept.
 */
export function partyFor(tx: Tx, name: string, kind: PartyKind): Counterparty {
  const found = findInIndex(partyIndex(tx), name, kind);
  if (!found) {
    return tx.insert(counterparties).values({
      name, kind, hue: kind === 'person' ? PERSON_HUES[name.length % PERSON_HUES.length] : undefined,
    }).returning().get();
  }
  const aliases = withAlias(found, name);
  const upgrade = found.kind === 'other' && kind !== 'other';
  if (!aliases && !upgrade) return found;
  return tx.update(counterparties).set({
    ...(aliases ? { aliases } : {}),
    ...(upgrade ? { kind, hue: found.hue ?? (kind === 'person' ? PERSON_HUES[name.length % PERSON_HUES.length] : null) } : {}),
    dirty: 1,
  }).where(eq(counterparties.id, found.id)).returning().get();
}

const SAME_SMS_SECONDS = 60;

/**
 * This payment already saved from the same SMS on another phone or install, where
 * the message ID differs: same bank, same amount, within a minute, and the same
 * balance when both SMS print one. Deleted payments count, so they stay deleted.
 * Two equal payments at one bank within a minute without balances are read as one.
 */
function sameSms(tx: Tx, parsed: ParsedSms, timestamp: number): boolean {
  const julian = timestamp / 86_400_000 + 2_440_587.5;
  return tx.select({ id: transactions.id })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, sql`coalesce(${transactions.account_id}, ${transactions.to_account_id})`))
    .where(and(
      eq(transactions.amount, parsed.amount),
      inArray(transactions.source, ['sms', 'import']),
      eq(accounts.institution, parsed.institution),
      sql`abs(julianday(${transactions.occurred_at}) - ${julian}) * 86400 <= ${SAME_SMS_SECONDS}`,
      parsed.balance === null ? undefined : or(isNull(transactions.balance_after), eq(transactions.balance_after, parsed.balance)),
    ))
    .limit(1)
    .get() !== undefined;
}

/**
 * A pasted message has only a day, not a minute: a payment from the same bank, of
 * the same amount, on that local day may be this one. Shown as a warning, not a block.
 */
export function sameDayPayment(parsed: ParsedSms, timestamp: number): boolean {
  const day = new Date(timestamp);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const julian = (ms: number) => ms / 86_400_000 + 2_440_587.5;
  return db.select({ id: transactions.id })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, sql`coalesce(${transactions.account_id}, ${transactions.to_account_id})`))
    .where(and(
      eq(transactions.amount, parsed.amount),
      isNull(transactions.deleted_at),
      parsed.institution ? eq(accounts.institution, parsed.institution) : undefined,
      sql`julianday(${transactions.occurred_at}) >= ${julian(start)}`,
      sql`julianday(${transactions.occurred_at}) < ${julian(start + 86_400_000)}`,
    ))
    .limit(1)
    .get() !== undefined;
}

/**
 * A card payment in another currency: its key leaves out the rupees, which can be worked
 * out differently next time. `estimated` rupees always go to Review.
 */
export type ForeignDetails = { key: string; note: string; estimated: boolean };

/** Hash local provider identity plus time; repeats (including deleted entries) stay skipped. */
export async function saveSms(message: SmsMessage, parsed: ParsedSms, source: 'sms' | 'import' = 'sms', foreign?: ForeignDetails): Promise<boolean> {
  const legacyKey = foreign ? await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, foreign.key) : await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,
    ['sms-v1', message.id, message.timestamp, parsed.institution, parsed.amount, parsed.direction].join('|'));
  const sourceKey = !foreign && parsed.reference
    ? await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,
      ['bank-reference-v1', parsed.institution, parsed.last4, parsed.reference, parsed.amount, parsed.direction].join('|'))
    : legacyKey;
  return db.transaction((tx) => {
    if (tx.select({ id: transactions.id }).from(transactions).where(or(eq(transactions.source_key, sourceKey), eq(transactions.source_key, legacyKey))).get()) return false;
    if (!foreign && sameSms(tx, parsed, message.timestamp)) return false;
    const account = accountFor(tx, parsed);
    // A cash withdrawal moves money into your Cash account.
    const cash = parsed.cash ? tx.select().from(accounts).where(and(eq(accounts.kind, 'cash'), isNull(accounts.deleted_at))).get() : undefined;
    // A transfer received ("loaded to your Khalti") goes into this account; where it came from is unknown.
    const into = parsed.direction === 'transfer' && parsed.flow === 'in';
    const category = parsed.category ? tx.select().from(categories).where(and(
      eq(categories.name, parsed.category), isNull(categories.deleted_at),
    )).get() : undefined;
    const party = parsed.party ? partyFor(tx, parsed.party, parsed.partyKind) : undefined;
    const keyInput = {
      partyId: party?.id ?? null,
      partyName: party?.name ?? parsed.party,
      merchantCode: parsed.merchantCode,
      accountId: account.id,
      direction: parsed.direction,
      paymentMethod: parsed.method,
      amount: parsed.amount,
    };
    const reviewKey = computeReviewKey(keyInput);
    const ruleKey = computeRuleKey(keyInput);
    const rule = ruleKey
      ? tx.select().from(categoryRules).where(and(eq(categoryRules.key, ruleKey), isNull(categoryRules.deleted_at))).get()
      : undefined;
    const trustedRuleCategory = rule && canAutoFileRule(rule) ? rule.category_id : null;
    const highConfidenceCategory = party?.default_category_id ?? trustedRuleCategory;
    const autoSorted = foreign?.estimated !== true && (parsed.direction === 'transfer' || highConfidenceCategory !== null);

    tx.insert(transactions).values({
      account_id: into ? null : account.id, to_account_id: into ? account.id : cash?.id, counterparty_id: party?.id,
      category_id: highConfidenceCategory ?? category?.id ?? undefined,
      amount: parsed.amount, direction: parsed.direction,
      occurred_at: new Date(message.timestamp).toISOString(),
      source, source_key: sourceKey, balance_after: parsed.balance,
      note: foreign?.note,
      payment_method: parsed.method,
      merchant_code: parsed.merchantCode,
      review_key: reviewKey,
      auto_sorted: autoSorted,
      needs_review: !autoSorted,
    }).run();
    if (source === 'sms') recordSmsMetric(autoSorted, message.timestamp);
    return true;
  });
}
