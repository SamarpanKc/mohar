// Dates for people everywhere: the phone's own timezone and language, with
// Gregorian by default and Bikram Sambat as an option (Settings › Dates).
import { t } from '@/i18n/en';

import { addBsMonths, bsMonthName, bsToLocal, toBS } from './bs';
import { deviceLocale } from './locale';
import { getSettings, type CalendarSystem } from './settings';

const DAY_MS = 24 * 60 * 60 * 1000;
const pad2 = (n: number) => String(n).padStart(2, '0');

function system(): CalendarSystem {
  return getSettings().calendar;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function fmt(options: Intl.DateTimeFormatOptions, date: Date): string {
  const tag = deviceLocale().languageTag;
  const key = `${tag}|${JSON.stringify(options)}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(tag, options);
    } catch {
      f = new Intl.DateTimeFormat('en-US', options);
    }
    formatters.set(key, f);
  }
  return f.format(date);
}

/** "2026-10-23", the local calendar day. Use it to group rows by day. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Weeks start on Sunday. */
export function startOfWeek(date: Date): Date {
  return addDays(startOfDay(date), -date.getDay());
}

export type MonthRange = {
  /** First instant of the month (inclusive). */
  start: Date;
  /** First instant of the next month (exclusive). */
  end: Date;
  /** "October" / "Kartik" */
  name: string;
  /** "October 2026" / "Kartik 2083" */
  label: string;
};

/** The month containing `date`, shifted by `offset` months, in the chosen calendar. */
export function monthRange(date: Date = new Date(), offset = 0): MonthRange {
  if (system() === 'bs') {
    const bs = toBS(date);
    const m = addBsMonths(bs.year, bs.month, offset);
    const next = addBsMonths(m.year, m.month, 1);
    const name = bsMonthName(m.month);
    return { start: bsToLocal(m.year, m.month, 1), end: bsToLocal(next.year, next.month, 1), name, label: `${name} ${m.year}` };
  }
  const start = new Date(date.getFullYear(), date.getMonth() + offset, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  return {
    start,
    end,
    name: fmt({ month: 'long' }, start),
    label: fmt({ month: 'long', year: 'numeric' }, start),
  };
}

/** "Oct 21" / "Kartik 4" */
export function formatShortDate(date: Date): string {
  if (system() === 'bs') {
    const bs = toBS(date);
    return `${bsMonthName(bs.month)} ${bs.day}`;
  }
  return fmt({ month: 'short', day: 'numeric' }, date);
}

/** "23 Oct 2026" in the phone's own order. Always Gregorian (it is the reference date). */
export function formatFullDate(date: Date): string {
  return fmt({ day: 'numeric', month: 'short', year: 'numeric' }, date);
}

/** "6:42 pm" or "18:42", as the phone is set. */
export function formatTime(date: Date): string {
  return fmt({ hour: 'numeric', minute: '2-digit', hour12: !deviceLocale().uses24hourClock }, date);
}

/** "Sun", "Mon" … */
export function formatWeekdayShort(date: Date): string {
  return fmt({ weekday: 'short' }, date);
}

/** "Today", "Yesterday", "Wednesday, October 21" (or "Kartik 4, Tuesday"), with the year when older. */
export function formatDayHeader(date: Date, now: Date = new Date()): string {
  const key = dayKey(date);
  if (key === dayKey(now)) return t.day.today;
  if (key === dayKey(new Date(now.getTime() - DAY_MS))) return t.day.yesterday;
  if (system() === 'bs') {
    const bs = toBS(date);
    const label = `${bsMonthName(bs.month)} ${bs.day}`;
    return bs.year < toBS(now).year ? `${label}, ${bs.year}` : `${label}, ${fmt({ weekday: 'long' }, date)}`;
  }
  if (date.getFullYear() < now.getFullYear()) return fmt({ month: 'long', day: 'numeric', year: 'numeric' }, date);
  return fmt({ weekday: 'long', month: 'long', day: 'numeric' }, date);
}

/** "Today, 8:42 am", "Oct 21, 8:42 am" */
export function formatWhen(date: Date, now: Date = new Date()): string {
  const key = dayKey(date);
  const day =
    key === dayKey(now) ? t.day.today : key === dayKey(new Date(now.getTime() - DAY_MS)) ? t.day.yesterday : formatShortDate(date);
  return `${day}, ${formatTime(date)}`;
}
