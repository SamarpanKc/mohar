import { addDays, dayKey, type MonthRange } from '@/lib/calendar';

import type { TimelineRow } from './queries';
import { inRange, isSpending } from './selectors';

type Range = Pick<MonthRange, 'start' | 'end'>;

export type MonthPace = {
  /** Spending per day, from the 1st to today (or to the last day of an older month). */
  days: { date: Date; spent: number }[];
  /** Days in the whole month, so the line leaves room for the days still to come. */
  totalDays: number;
  /** Spent divided by the days so far, today included. Whole minor units. */
  average: number;
  /**
   * Spent so far minus what the month before had reached by the same point (an older
   * month compares whole with whole). Null unless payments go back past that month's
   * start: a half-recorded month would look cheaper than it was.
   */
  change: number | null;
};

/** What the month card shows when you tap it or slide along its line. */
export function monthPace(rows: readonly TimelineRow[], range: Range, previous: Range, now: Date): MonthPace {
  const current = now.getTime() < range.end.getTime();
  const todayKey = dayKey(now);
  const days: MonthPace['days'] = [];
  let totalDays = 0;
  let reachedToday = false;
  for (let date = range.start; date.getTime() < range.end.getTime(); date = addDays(date, 1)) {
    totalDays += 1;
    if (!reachedToday) days.push({ date, spent: 0 });
    if (current && dayKey(date) === todayKey) reachedToday = true;
  }

  // The same day number and time of day last month, or its end when that month was shorter.
  const passedDays = days.length - 1;
  const sameTime = addDays(previous.start, passedDays);
  sameTime.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  const until = current ? Math.min(sameTime.getTime(), previous.end.getTime()) : previous.end.getTime();

  const index = new Map(days.map((d, i) => [dayKey(d.date), i]));
  let spent = 0;
  let before = 0;
  let reachesBack = false;
  for (const row of rows) {
    const at = Date.parse(row.occurredAt);
    if (at < previous.start.getTime()) reachesBack = true;
    if (!isSpending(row)) continue;
    if (inRange(row.occurredAt, range)) {
      spent += row.amount;
      const i = index.get(dayKey(new Date(at)));
      if (i !== undefined) days[i].spent += row.amount;
    } else if (at >= previous.start.getTime() && at < until) {
      before += row.amount;
    }
  }
  return { days, totalDays, average: Math.round(spent / Math.max(1, days.length)), change: reachesBack ? spent - before : null };
}

/** The day under a finger at `x` on a line `width` wide; past the last day it stays on the last day. */
export function dayAt(x: number, width: number, totalDays: number, shownDays: number): number {
  'worklet';
  if (width <= 0 || totalDays <= 1) return 0;
  const i = Math.round((x / width) * (totalDays - 1));
  return Math.max(0, Math.min(shownDays - 1, i));
}
