import { addDays, dayKey, startOfDay, startOfWeek, type MonthRange } from '@/lib/calendar';

import type { TimelineRow } from './queries';
import { safeToSpend } from './safeToSpend';
import { isSpending } from './selectors';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Good days a week needs. A week has room for one or two big days, like rent. */
export const WEEK_GOAL = 5;
/** How far back the week streak and the best streak look. */
const WEEKS_BACK = 52;
/** No spending this long means capture is probably off, so there is nothing honest to show. */
const QUIET_DAYS = 14;

export type BudgetDayState =
  /** Spent no more than that day's share. */
  | 'good'
  /** Spent more than that day's share. */
  | 'missed'
  /** Today, still within its share. It is judged tomorrow, once late SMS are in. */
  | 'open'
  | 'future'
  /** Before Mohar has any spending, so it doesn't count either way. */
  | 'none';

export type BudgetWeek = {
  /** Sunday first. */
  days: { date: Date; state: BudgetDayState }[];
  /** Good days this week, today only once it is over. */
  good: number;
  goal: number;
  /** Weeks in a row that reached the goal, this week included once it has. */
  weeks: number;
  /** The longest run of such weeks in the last year. */
  best: number;
  /** This month: what good days left unspent of their share, today not included. Minor units. */
  kept: number;
};

type Day = { date: Date; state: BudgetDayState; left: number };

/**
 * The weekly goal behind "Safe to spend today": a good day is one that stays within that day's share.
 * A missed day never resets anything; a week counts when it has WEEK_GOAL good days.
 * Each past day is judged with the limit you have now, as no older limit is kept.
 */
export function budgetWeek({ rows, limit, now, major, monthOf }: {
  rows: readonly TimelineRow[];
  limit: number;
  now: Date;
  /** Minor units in one major unit (100 paisa). */
  major: number;
  /** The month a day belongs to, in the calendar the user picked. */
  monthOf: (date: Date) => Pick<MonthRange, 'start' | 'end'>;
}): BudgetWeek | null {
  if (limit <= 0) return null;

  const spentByDay = new Map<string, number>();
  let firstSpend = Infinity;
  let lastSpend = -Infinity;
  for (const row of rows) {
    if (!isSpending(row)) continue;
    const at = new Date(row.occurredAt);
    if (!Number.isFinite(at.getTime())) continue;
    const key = dayKey(at);
    spentByDay.set(key, (spentByDay.get(key) ?? 0) + row.amount);
    const day = startOfDay(at).getTime();
    if (day < firstSpend) firstSpend = day;
    if (day > lastSpend) lastSpend = day;
  }
  const today = startOfDay(now);
  if (!Number.isFinite(firstSpend) || today.getTime() - lastSpend > QUIET_DAYS * DAY_MS) return null;

  const spentOn = (date: Date) => spentByDay.get(dayKey(date)) ?? 0;
  const thisWeek = startOfWeek(now);
  const from = addDays(thisWeek, -7 * (WEEKS_BACK - 1));
  const until = addDays(thisWeek, 7);

  // Walk day by day, keeping what each month had spent before the day.
  const days: Day[] = [];
  let month: { start: number; end: number; totalDays: number } | null = null;
  let spentBefore = 0;
  for (let date = from; date.getTime() < until.getTime(); date = addDays(date, 1)) {
    const time = date.getTime();
    if (!month || time < month.start || time >= month.end) {
      const range = monthOf(date);
      const start = startOfDay(range.start);
      month = { start: start.getTime(), end: range.end.getTime(), totalDays: daysBetween(start, range.end) };
      spentBefore = 0;
      for (let d = start; d.getTime() < time; d = addDays(d, 1)) spentBefore += spentOn(d);
    }
    const spent = spentOn(date);
    let state: BudgetDayState;
    let left = 0;
    if (time > today.getTime()) state = 'future';
    else if (time < firstSpend) state = 'none';
    else {
      const share = safeToSpend({
        limit,
        spent: spentBefore + spent,
        spentToday: spent,
        daysLeft: daysBetween(date, new Date(month.end)),
        totalDays: month.totalDays,
        available: null,
        major,
      }).perDay;
      if (spent > share) state = 'missed';
      else if (time === today.getTime()) state = 'open';
      else {
        state = 'good';
        left = share - spent;
      }
    }
    days.push({ date, state, left });
    spentBefore += spent;
  }

  const weeks: Day[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const goodIn = (week: Day[]) => week.reduce((n, d) => (d.state === 'good' ? n + 1 : n), 0);
  const reached = weeks.map((week) => goodIn(week) >= WEEK_GOAL);

  // This week can still reach the goal, so until it does it neither adds to the run nor ends it.
  let run = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    if (reached[i]) run += 1;
    else if (i < weeks.length - 1) break;
  }
  let best = 0;
  let current = 0;
  for (const hit of reached) {
    current = hit ? current + 1 : 0;
    best = Math.max(best, current);
  }

  const thisMonth = monthOf(now);
  const kept = days.reduce(
    (sum, d) => (d.state === 'good' && d.date.getTime() >= thisMonth.start.getTime() && d.date.getTime() < thisMonth.end.getTime() ? sum + d.left : sum),
    0,
  );
  const week = weeks[weeks.length - 1];
  return {
    days: week.map(({ date, state }) => ({ date, state })),
    good: goodIn(week),
    goal: WEEK_GOAL,
    weeks: run,
    best,
    kept,
  };
}

/** Whole calendar days from a to b; rounding keeps a daylight-saving day from counting short. */
function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}
