// Cards you load from your own bank account (Global IME's e-com card): the load is a move
// between your accounts, and the payments in another currency are the spending. Both need
// the whole scan first, so scan.ts collects them in a batch and settles it at the end.
import { and, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import { accounts, transactions, type Account } from '@/db/schema';
import { numbersMatch } from '@/lib/accountNumbers';
import { getSettings } from '@/lib/settings';
import type { SmsMessage } from '@/lib/smsReader';

import { rupeesFor, type Charge, type Load } from './cardRate';
import type { ForeignCharge, ParsedSms } from './parseSms';
import { accountFor, saveSms } from './saveSms';

export type CardBatch = {
  loads: { timestamp: number; parsed: ParsedSms }[];
  charges: { message: SmsMessage; charge: ForeignCharge }[];
  /** Transaction IDs of "Deposited … from A/C" SMS: the receiving account is yours too. */
  deposited: Set<string>;
};
export const newBatch = (): CardBatch => ({ loads: [], charges: [], deposited: new Set() });

const SAME_SMS = 60_000;
const NOTE = /^([A-Z]{3}) (\d+)\.(\d{2})\b/;
const noteOf = (charge: ForeignCharge) => `${charge.currency} ${Math.floor(charge.amount / 100)}.${String(charge.amount % 100).padStart(2, '0')}`;

function yourAccount(institution: string, last4: string): Account | undefined {
  return db.select().from(accounts).where(and(eq(accounts.institution, institution), isNull(accounts.deleted_at))).all()
    .find((a) => numbersMatch(a.last4, last4) || a.aliases.some((n) => numbersMatch(n, last4)));
}

/**
 * Turns saved "From A/C To A/C" payments into transfers when the other account is yours:
 * Mohar knows it, it pays by card in this scan, or the bank told you about the deposit too.
 * Outside a full scan only payments waiting for review change, so one you corrected stays.
 */
function linkLoads(batch: CardBatch, all: boolean): void {
  for (const { timestamp, parsed } of batch.loads) {
    const to = parsed.toLast4;
    if (!to || !parsed.last4 || numbersMatch(to, parsed.last4)) continue;
    const yours = batch.charges.some(({ charge }) => charge.institution === parsed.institution && numbersMatch(charge.last4, to)) ||
      (parsed.reference !== undefined && batch.deposited.has(parsed.reference));
    const card = yourAccount(parsed.institution, to) ??
      (yours ? db.transaction((tx) => accountFor(tx, { ...parsed, last4: to, numberKind: 'account' })) : undefined);
    const from = yourAccount(parsed.institution, parsed.last4);
    if (!card || !from || card.id === from.id) continue;
    const ids = db.select().from(transactions).where(and(
      eq(transactions.account_id, from.id), eq(transactions.amount, parsed.amount), eq(transactions.direction, 'out'),
      eq(transactions.source, 'sms'), isNull(transactions.deleted_at),
    )).all()
      .filter((t) => Math.abs(Date.parse(t.occurred_at) - timestamp) <= SAME_SMS && (all || t.needs_review))
      .map((t) => t.id);
    if (ids.length === 0) continue;
    db.update(transactions).set({
      direction: 'transfer', to_account_id: card.id, category_id: null, needs_review: false, auto_sorted: true,
      dirty: 1, updated_at: new Date().toISOString(),
    }).where(inArray(transactions.id, ids)).run();
  }
}

/** Saves the batch's card payments in rupees; ones with no load to go by stay skipped. */
async function saveCharges(batch: CardBatch): Promise<ParsedSms[]> {
  const added: ParsedSms[] = [];
  for (const { message, charge } of batch.charges) {
    const card = yourAccount(charge.institution, charge.last4);
    if (!card) continue;
    const at = message.timestamp;
    const note = noteOf(charge);
    const moves = db.select().from(transactions).where(eq(transactions.account_id, card.id)).all()
      .map((t) => ({ ...t, at: Date.parse(t.occurred_at), paid: NOTE.exec(t.note ?? '') }));
    if (moves.some((t) => t.paid && t.note?.startsWith(note) && Math.abs(t.at - at) <= SAME_SMS)) continue;
    // An account with rupee payments of its own isn't a loaded card, so its transfers say nothing about a rate.
    if (moves.some((t) => !t.paid && !t.deleted_at && t.source === 'sms')) continue;
    const loads: Load[] = db.select().from(transactions)
      .where(and(eq(transactions.to_account_id, card.id), eq(transactions.direction, 'transfer'), isNull(transactions.deleted_at))).all()
      .map((t) => ({ at: Date.parse(t.occurred_at), amount: t.amount }));
    const paid = new Map<string, Charge>();
    for (const t of moves) {
      if (t.paid && t.paid[1] === charge.currency) paid.set(`${t.at}|${t.note}`, { at: t.at, amount: Number(t.paid[2]) * 100 + Number(t.paid[3]) });
    }
    for (const other of batch.charges) {
      if (other.charge.institution !== charge.institution || !numbersMatch(other.charge.last4, charge.last4) || other.charge.currency !== charge.currency) continue;
      const key = `${other.message.timestamp}|${noteOf(other.charge)}`;
      if (!paid.has(key)) paid.set(key, { at: other.message.timestamp, amount: other.charge.amount });
    }
    const cost = rupeesFor({ at, amount: charge.amount }, loads, [...paid.values()]);
    if (!cost) continue;
    const parsed: ParsedSms = {
      institution: charge.institution, accountKind: card.kind === 'card' ? 'card' : 'bank', last4: charge.last4, amount: cost.amount,
      direction: 'out', currency: 'NPR', party: charge.party, partyKind: charge.party ? 'merchant' : 'other', category: charge.category,
      balance: null, cash: false, flow: 'out', numberKind: 'account', method: 'card', merchantCode: null, toLast4: null,
    };
    const saved = await saveSms(message, parsed, 'sms', {
      key: ['foreign-v1', charge.institution, charge.last4, note, at].join('|'), note, estimated: cost.estimated,
    });
    if (saved) added.push(parsed);
  }
  return added;
}

export async function settleCards(batch: CardBatch, options: { all: boolean }): Promise<ParsedSms[]> {
  // SMS are read in NPR; nothing is converted into another app currency.
  if (getSettings().currency !== 'NPR') return [];
  linkLoads(batch, options.all);
  return saveCharges(batch);
}
