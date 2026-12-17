// Keeps the evening reminder ready: tonight's line is rebuilt from the database
// whenever the numbers may have changed (app opened, back in front, sent to the
// background, after an SMS scan), and the alarm only shows the saved line.
import { and, count, eq, isNull, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { categories, transactions } from '@/db/schema';
import { dayKey } from '@/lib/calendar';
import { t as strings } from '@/i18n/en';
import { callNameOf } from '@/lib/callName';
import { formatMoney, maskedMoney } from '@/lib/money';
import { getSettings } from '@/lib/settings';
import { markAppOpened, saveReminderDraft, setReminderSchedule } from '@/lib/smsReader';

import { statsFromRows } from './dayStats';
import { reminderLine, type DayStats } from './reminderText';

const DAY = 86_400_000;

/** Today's numbers from the database: the last 31 days of payments and everything waiting for a look. */
export function todayStats(now = new Date()): DayStats {
  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 31).toISOString();
  const rows = db
    .select({
      id: transactions.id, amount: transactions.amount, direction: transactions.direction,
      occurredAt: transactions.occurred_at, excluded: categories.excluded_from_spending,
      accountId: transactions.account_id, toAccountId: transactions.to_account_id,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.category_id, categories.id))
    // julianday() reads both "Z" and "+00:00" times, which synced rows mix.
    .where(and(isNull(transactions.deleted_at), sql`julianday(${transactions.occurred_at}) >= julianday(${since})`))
    .all();
  const waiting = db.select({ n: count() }).from(transactions)
    .where(and(isNull(transactions.deleted_at), eq(transactions.needs_review, true))).get()?.n ?? 0;
  return statsFromRows(rows, waiting, now);
}

/** The line for tonight, also shown at the top of the bell sheet (where amounts may be hidden). */
export function tonightLine(stats: DayStats, now = new Date(), masked = false, you = ''): { title: string; text: string } {
  const dayNumber = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / DAY);
  return reminderLine(stats, dayNumber, (minor) => (masked ? maskedMoney() : formatMoney(minor)), you);
}

/** Rebuild and save tonight's line. Safe to call often; never throws. */
export function refreshReminder(now = new Date()): void {
  try {
    const line = tonightLine(todayStats(now), now, false, callNameOf(getSettings()));
    saveReminderDraft(dayKey(now), line.title, line.text, strings.reminder.fallbackTitle, strings.reminder.fallbackText);
  } catch {
    // Tonight falls back to the plain line.
  }
}

/** Set the alarm from Settings (on, time). */
export function applyReminderSchedule(): void {
  const { reminderOn, reminderTime } = getSettings();
  const [hour, minute] = reminderTime.split(':').map(Number);
  setReminderSchedule(reminderOn, hour, minute);
}

/** The app is open now: opening it in the evening counts as having checked today. */
export function noteAppOpened(): void {
  markAppOpened(Date.now());
}
