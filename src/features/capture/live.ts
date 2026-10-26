// Keeps the timeline current after the 90-day import:
// - every time Mohar opens or comes back, it reads SMS since the last scan;
// - when a bank SMS arrives, Android wakes Mohar (plugins/sms/MoharSmsReceiver.kt)
//   and onNewSms reads the inbox, even if the app was closed.
// Both read the inbox; the SMS text itself never reaches this code from Android.
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { AppState } from 'react-native';

import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { cleanUpAccounts } from '@/db/cleanup';
import { loadSettings } from '@/db/settings';
import type { ParsedSms } from '@/features/onboarding/parseSms';
import { catchUp, exclusive } from '@/features/onboarding/scan';
import { applyReminderSchedule, noteAppOpened, refreshReminder } from '@/features/reminder/reminder';
import { t as strings } from '@/i18n/en';
import { ensureNewSmsAccess } from '@/lib/captureAccess';
import { currencyInfo } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { getSettings, settingsLoaded } from '@/lib/settings';
import { notifyPayment } from '@/lib/smsReader';

import { reconcileTransfers } from './transfers';

/** Task name registered in index.ts and started by MoharSmsTaskService.kt. */
export const NEW_SMS_TASK = 'MoharNewSms';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// After every scan, own-account moves found among the payments become transfers.
const quietly = async () => {
  const result = await catchUp().catch(() => null);
  await exclusive(reconcileTransfers).catch(() => null);
  await exclusive(cleanUpAccounts).catch(() => null);
  // New payments change tonight's reminder line.
  refreshReminder();
  return result;
};

/** Called once the database is ready. Returns a cleanup for the app-state listener. */
export function startCapture(): () => void {
  noteAppOpened();
  applyReminderSchedule();
  void ensureNewSmsAccess().then(quietly);
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') { noteAppOpened(); void quietly(); }
    // Edits made just now (categories, deletes) count in tonight's line.
    if (state === 'background') refreshReminder();
  });
  return () => sub.remove();
}

/** "Paid Himalayan Java Rs 450", "Received Rs 85,000 in NIC Asia". */
export function describePayment(payment: ParsedSms, currency = getSettings().currency): string {
  const amount = formatMoney(payment.amount, 'out', currencyInfo(currency));
  const c = strings.captureLive;
  if (payment.direction === 'transfer') return c.moved(amount, payment.institution);
  if (payment.direction === 'out') return payment.party ? c.paidTo(payment.party, amount) : c.paidFrom(amount, payment.institution);
  return payment.party ? c.receivedFrom(amount, payment.party) : c.receivedIn(amount, payment.institution);
}

/** Headless task: a bank-like SMS just arrived. */
export async function onNewSms(): Promise<void> {
  // Started with the app closed: nothing has opened the database yet.
  if (!settingsLoaded()) {
    await migrate(db, migrations);
    await loadSettings(db);
  }
  let added: ParsedSms[] = [];
  // The SMS app writes the message to the inbox a moment after Android announces it.
  for (const delay of [2500, 7000]) {
    await wait(delay);
    added = added.concat((await quietly())?.added ?? []);
    if (added.length > 0) break;
  }
  if (added.length === 0 || AppState.currentState === 'active') return;
  const latest = added[added.length - 1];
  const text = added.length > 1 ? strings.captureLive.more(added.length - 1) : strings.captureLive.tap;
  notifyPayment(describePayment(latest), text, 'mohar://review');
}
