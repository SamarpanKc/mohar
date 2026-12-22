// Keeps the timeline current:
// - every time Mohar opens or comes back, it reads SMS since the last scan;
// - when a bank SMS arrives, Android wakes Mohar (plugins/sms/MoharSmsReceiver.kt)
//   and onNewSms reads the inbox, even if the app was closed;
// - with notification access instead, each payment alert arrives in onNewAlert
//   (plugins/sms/MoharAlerts.kt), and alerts kept while Mohar couldn't start are
//   picked up on the next open. Alert text is parsed here and never stored or sent.
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { AppState } from 'react-native';

import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { cleanUpAccounts } from '@/db/cleanup';
import { loadSettings } from '@/db/settings';
import type { ParsedSms } from '@/features/onboarding/parseSms';
import { catchUp, exclusive, saveAlerts } from '@/features/onboarding/scan';
import { applyReminderSchedule, noteAppOpened, refreshReminder } from '@/features/reminder/reminder';
import { t as strings } from '@/i18n/en';
import { ensureNewSmsAccess } from '@/lib/captureAccess';
import { currencyInfo } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { getSettings, settingsLoaded } from '@/lib/settings';
import { alertMessage, notifyPayment, takeAlerts, type AlertData } from '@/lib/smsReader';

import { reconcileTransfers } from './transfers';

/** Task name registered in index.ts and started by MoharSmsTaskService.kt. */
export const NEW_SMS_TASK = 'MoharNewSms';
/** Task name registered in index.ts and started by MoharAlertTaskService (MoharAlerts.kt). */
export const NEW_ALERT_TASK = 'MoharNewAlert';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Whether anything the tidy-up reads changed since it last ran, so just coming back to the app
// doesn't read every payment again. Always true in the background tasks, where nothing listens.
let changed = true;
let tidiedFor = '';
// After a scan, own-account moves found among the payments become transfers.
async function tidyUp(): Promise<void> {
  // Your name decides which payments are to yourself (findTransfers).
  const { name } = getSettings();
  if (!changed && name === tidiedFor) return;
  changed = false;
  tidiedFor = name;
  // A step that failed runs again next time.
  const retry = () => { changed = true; };
  await exclusive(reconcileTransfers).catch(retry);
  await exclusive(cleanUpAccounts).catch(retry);
}
const quietly = async () => {
  const result = await catchUp().catch(() => null);
  const alerts = await saveAlerts(await takeAlerts()).catch(() => null);
  // Change events arrive a moment later than the saves themselves.
  if (result?.added.length || alerts?.length) changed = true;
  await tidyUp();
  // New payments change tonight's reminder line.
  refreshReminder();
  return result;
};

/** Called once the database is ready. Returns a cleanup for the app-state listener. */
export function startCapture(): () => void {
  noteAppOpened();
  applyReminderSchedule();
  // Settings change on every scan and are not part of what is tidied.
  const changes = addDatabaseChangeListener(({ tableName }) => { if (tableName !== 'settings') changed = true; });
  void ensureNewSmsAccess().then(quietly);
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') { noteAppOpened(); void quietly(); }
    // Edits made just now (categories, deletes) count in tonight's line.
    if (state === 'background') refreshReminder();
  });
  return () => { sub.remove(); changes.remove(); };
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
  announce(added);
}

/** Headless task: a payment-like alert from a messages, wallet or bank app. */
export async function onNewAlert(alert: AlertData): Promise<void> {
  if (!settingsLoaded()) {
    await migrate(db, migrations);
    await loadSettings(db);
  }
  const added = await saveAlerts([alertMessage(alert)]).catch((): ParsedSms[] => []);
  if (added.length === 0) return;
  changed = true;
  await tidyUp();
  refreshReminder();
  announce(added);
}

/** "Paid Himalayan Java Rs 450" when Mohar isn't open; the same SMS seen twice is saved, and told, once. */
function announce(added: ParsedSms[]): void {
  if (added.length === 0 || AppState.currentState === 'active') return;
  const latest = added[added.length - 1];
  const text = added.length > 1 ? strings.captureLive.more(added.length - 1) : strings.captureLive.tap;
  notifyPayment(describePayment(latest), text, 'mohar://review');
}
