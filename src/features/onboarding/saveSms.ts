import { and, eq, isNull, or } from 'drizzle-orm';
import * as Crypto from 'expo-crypto';
import { db } from '@/db/client';
import { accounts, categories, counterparties, transactions } from '@/db/schema';
import type { SmsMessage } from '@/lib/smsReader';
import type { ParsedSms } from './parseSms';

/** Hash local provider identity plus time; repeats (including deleted entries) stay skipped. */
export async function saveSms(message: SmsMessage, parsed: ParsedSms, source: 'sms' | 'import' = 'sms'): Promise<boolean> {
  const legacyKey = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,
    ['sms-v1', message.id, message.timestamp, parsed.institution, parsed.amount, parsed.direction].join('|'));
  const sourceKey = parsed.reference
    ? await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,
      ['bank-reference-v1', parsed.institution, parsed.last4, parsed.reference, parsed.amount, parsed.direction].join('|'))
    : legacyKey;
  return db.transaction((tx) => {
    if (tx.select({ id: transactions.id }).from(transactions).where(or(eq(transactions.source_key, sourceKey), eq(transactions.source_key, legacyKey))).get()) return false;
    const account = tx.select().from(accounts).where(and(
      eq(accounts.institution, parsed.institution),
      parsed.last4 ? eq(accounts.last4, parsed.last4) : isNull(accounts.last4),
      isNull(accounts.deleted_at),
    )).get() ?? tx.insert(accounts).values({
      name: parsed.institution, institution: parsed.institution, kind: 'bank', last4: parsed.last4,
    }).returning().get();
    const category = parsed.category ? tx.select().from(categories).where(and(
      eq(categories.name, parsed.category), isNull(categories.deleted_at),
    )).get() : undefined;
    const party = parsed.party ? tx.select().from(counterparties).where(and(
      eq(counterparties.name, parsed.party), isNull(counterparties.deleted_at),
    )).get() ?? tx.insert(counterparties).values({ name: parsed.party, kind: 'merchant' }).returning().get() : undefined;
    tx.insert(transactions).values({
      account_id: account.id, counterparty_id: party?.id, category_id: category?.id,
      amount: parsed.amount, direction: parsed.direction,
      occurred_at: new Date(message.timestamp).toISOString(),
      source, source_key: sourceKey, needs_review: true,
    }).run();
    return true;
  });
}

