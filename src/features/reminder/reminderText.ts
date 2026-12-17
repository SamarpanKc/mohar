// The evening reminder's words: picked from today's real numbers, a different
// line each night. Pure, so tests run it directly.
import { t as strings } from '@/i18n/en';

export type DayStats = {
  /** Real spending today (minor units). */
  spentToday: number;
  /** Average spending per day over the last 30 days (minor units); 0 when unknown. */
  usualDay: number;
  /** Everything waiting for a look, however old: never call it today's. */
  needsLook: number;
  duplicates: number;
  /** Any payment today, in or out. */
  paymentsToday: number;
};
export type ReminderKind = 'zero' | 'normal' | 'big' | 'review';

/** A big day is the bigger story, then payments to check, then a quiet or ordinary day. */
export function reminderKind(s: DayStats): ReminderKind {
  if (s.spentToday > 0 && s.usualDay > 0 && s.spentToday >= 2 * s.usualDay) return 'big';
  if (s.needsLook > 0) return 'review';
  if (s.spentToday === 0 && s.paymentsToday === 0) return 'zero';
  return 'normal';
}

/** Title with today's spending (and your name, when Mohar knows it), and a line that changes each day (`dayNumber`: days since 1970). */
export function reminderLine(s: DayStats, dayNumber: number, money: (minor: number) => string, you = ''): { title: string; text: string } {
  const r = strings.reminder;
  const kind = reminderKind(s);
  const spent = money(s.spentToday);
  const pick = <T>(list: readonly T[]) => list[((dayNumber % list.length) + list.length) % list.length];
  const title = s.spentToday === 0 && kind === 'review' ? r.titleCheck(you) : r.titleSpent(spent, you);
  if (kind === 'zero') return { title, text: pick(r.zero)() };
  if (kind === 'big') return { title, text: pick(r.big)(spent, money(s.usualDay)) };
  if (kind === 'review') return { title, text: pick(r.review)(s.needsLook, s.paymentsToday) };
  return { title, text: pick(r.normal)(spent) };
}

/** "20:30" → "8:30 pm", "19:00" → "7 pm". */
export function clockLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}
