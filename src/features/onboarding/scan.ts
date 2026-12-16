// Reads the SMS inbox for a time window and saves the payments it finds. Shared by
// the 90-day import, the catch-up scan on every open, and the new-SMS task.
import { checkSms } from '@/lib/captureAccess';
import { getSettings, updateSettings } from '@/lib/settings';
import { readSmsPage, smsReaderAvailable, type SmsMessage } from '@/lib/smsReader';
import { newBatch, settleCards, type CardBatch } from './cards';
import { classifySms, depositedReference, type ParsedSms, type SkipReason } from './parseSms';
import { hasPayments, saveSms } from './saveSms';

export const IMPORT_DAYS = 90;
const DAY = 86_400_000;
const PAGE = 200;
// Each catch-up rereads a few hours before the last scan; repeats are skipped by source key.
const OVERLAP = 6 * 3_600_000;

export type Outcome =
  | { kind: 'added' | 'duplicate'; parsed: ParsedSms }
  | { kind: 'otherCurrency'; parsed: ParsedSms }
  | { kind: 'skipped'; reason: SkipReason };
export type ScanResult = { scanned: number; added: ParsedSms[]; duplicates: number; skipped: number; otherCurrency: number };

let queue: Promise<unknown> = Promise.resolve();
/** Runs scans one at a time, so the import, catch-up and new-SMS task never overlap. */
export function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Saves only in the app's currency. With no payments yet and the currency still
 * automatic, the first bank SMS sets it; a currency you picked is never replaced.
 */
async function currencyFits(parsed: ParsedSms): Promise<boolean> {
  const settings = getSettings();
  if (parsed.currency === settings.currency) return true;
  if (settings.currencySource === 'you' || hasPayments()) return false;
  await updateSettings({ currency: parsed.currency, currencySource: 'auto' });
  return true;
}

async function handle(message: SmsMessage, batch: CardBatch): Promise<Outcome> {
  const result = classifySms(message.sender, message.body);
  if ('skip' in result) {
    if (result.charge) batch.charges.push({ message, charge: result.charge });
    const twin = depositedReference(message.body);
    if (twin) batch.deposited.add(twin);
    return { kind: 'skipped', reason: result.skip };
  }
  if (!(await currencyFits(result.parsed))) return { kind: 'otherCurrency', parsed: result.parsed };
  const added = await saveSms(message, result.parsed);
  if (result.parsed.toLast4) batch.loads.push({ timestamp: message.timestamp, parsed: result.parsed });
  return { kind: added ? 'added' : 'duplicate', parsed: result.parsed };
}

/**
 * Payment alerts (bank SMS seen through your messages app, wallet app alerts) go
 * through the same rules as the inbox. Saved as SMS, so an alert and the inbox
 * copy of the same message are one payment.
 */
export function saveAlerts(messages: readonly SmsMessage[]): Promise<ParsedSms[]> {
  return exclusive(async () => {
    const added: ParsedSms[] = [];
    const batch = newBatch();
    for (const message of messages) {
      const outcome = await handle(message, batch);
      if (outcome.kind === 'added') added.push(outcome.parsed);
    }
    return added.concat(await settleCards(batch, { all: false }));
  });
}

/**
 * Every inbox message with start <= date < end, 200 per page, ordered by provider ID.
 * Own-card loads and foreign card payments collect in `batch`; call settleCards after the last window.
 */
export async function scanWindow(start: number, end: number, batch: CardBatch, onOutcome?: (outcome: Outcome) => void): Promise<ScanResult> {
  const result: ScanResult = { scanned: 0, added: [], duplicates: 0, skipped: 0, otherCurrency: 0 };
  let afterId = '0';
  while (true) {
    const messages = await readSmsPage(start, end, afterId);
    if (messages.length === 0) break;
    for (const message of messages) {
      const outcome = await handle(message, batch);
      result.scanned++;
      if (outcome.kind === 'added') result.added.push(outcome.parsed);
      else if (outcome.kind === 'duplicate') result.duplicates++;
      else if (outcome.kind === 'otherCurrency') result.otherCurrency++;
      else result.skipped++;
      onOutcome?.(outcome);
    }
    const nextId = messages[messages.length - 1].id;
    if (nextId === afterId) throw new Error('sms_page_stalled');
    afterId = nextId;
    if (messages.length < PAGE) break;
  }
  return result;
}

/**
 * Picks up SMS that arrived since the last scan (all 90 days the first time).
 * Waits for first run to finish, so it never races the import screen.
 * Returns null when SMS can't be read.
 */
export function catchUp(now = Date.now()): Promise<ScanResult | null> {
  return exclusive(async () => {
    const settings = getSettings();
    if (!settings.onboarded || !smsReaderAvailable || await checkSms() !== 'granted') return null;
    const floor = now - IMPORT_DAYS * DAY;
    const start = settings.smsScannedAt ? Math.max(floor, settings.smsScannedAt - OVERLAP) : floor;
    // A minute ahead covers a phone clock that is slightly behind the network's.
    const batch = newBatch();
    const result = await scanWindow(start, now + 60_000, batch);
    result.added.push(...await settleCards(batch, { all: !settings.smsScannedAt }));
    await updateSettings({ smsScannedAt: now, ...(settings.smsImportedAt ? {} : { smsImportedAt: new Date(now).toISOString() }) });
    return result;
  });
}

/** "Scan last 90 days again": forget where the last scan stopped; payments already saved are skipped. */
export async function rescanAll(now = Date.now()): Promise<ScanResult | null> {
  await exclusive(() => updateSettings({ smsScannedAt: 0 }));
  return catchUp(now);
}
