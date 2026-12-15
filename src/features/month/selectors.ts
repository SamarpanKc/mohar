import { addDays, dayKey, startOfWeek, type MonthRange } from '@/lib/calendar';
import type { HueName } from '@/db/schema';
import { isSpending } from '@/features/timeline/selectors';
import type { TimelineRow } from '@/features/timeline/queries';

type Range = Pick<MonthRange, 'start' | 'end'>;

const inRange = (row: TimelineRow, range: Range) => {
  const at = new Date(row.occurredAt).getTime();
  return at >= range.start.getTime() && at < range.end.getTime();
};

export type CategoryTotal = {
  key: string;
  name: string | null;
  icon: string | null;
  hue: HueName | null;
  total: number;
  count: number;
  previous: number;
};

/** Spending by category this month, with last month's total for the marker. Biggest first. */
export function byCategory(rows: readonly TimelineRow[], range: Range, previous: Range): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  const keyOf = (r: TimelineRow) => r.categoryName ?? '__none__';
  for (const r of rows) {
    if (!isSpending(r)) continue;
    const current = inRange(r, range);
    const before = inRange(r, previous);
    if (!current && !before) continue;
    const key = keyOf(r);
    const entry = map.get(key) ?? {
      key,
      name: r.categoryName,
      icon: r.categoryIcon,
      hue: r.categoryHue,
      total: 0,
      count: 0,
      previous: 0,
    };
    if (current) {
      entry.total += r.amount;
      entry.count += 1;
    } else {
      entry.previous += r.amount;
    }
    map.set(key, entry);
  }
  return [...map.values()].filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
}

export type Insight = {
  category: CategoryTotal;
  difference: number;
  topParty: { name: string; visits: number; total: number } | null;
};

/** The category that grew the most against last month, when last month had spending. */
export function biggestChange(rows: readonly TimelineRow[], categories: readonly CategoryTotal[], range: Range): Insight | null {
  const hadPrevious = categories.some((c) => c.previous > 0);
  if (!hadPrevious) return null;
  const grown = [...categories].sort((a, b) => b.total - b.previous - (a.total - a.previous))[0];
  if (!grown || grown.total - grown.previous <= 0) return null;
  const parties = new Map<string, { name: string; visits: number; total: number }>();
  for (const r of rows) {
    if (!isSpending(r) || !inRange(r, range) || (r.categoryName ?? '__none__') !== grown.key || !r.partyName) continue;
    const p = parties.get(r.partyName) ?? { name: r.partyName, visits: 0, total: 0 };
    p.visits += 1;
    p.total += r.amount;
    parties.set(r.partyName, p);
  }
  const topParty = [...parties.values()].sort((a, b) => b.total - a.total)[0] ?? null;
  return { category: grown, difference: grown.total - grown.previous, topParty };
}

export type WeekDay = { date: Date; spent: number; isToday: boolean; isFuture: boolean };

/** Sunday to Saturday of the week containing `now`. */
export function weekSpending(rows: readonly TimelineRow[], now: Date): WeekDay[] {
  const start = startOfWeek(now);
  const todayKey = dayKey(now);
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return { date, spent: 0, isToday: dayKey(date) === todayKey, isFuture: date.getTime() > now.getTime() };
  });
  const index = new Map(days.map((d, i) => [dayKey(d.date), i]));
  for (const r of rows) {
    if (!isSpending(r)) continue;
    const i = index.get(dayKey(new Date(r.occurredAt)));
    if (i !== undefined) days[i].spent += r.amount;
  }
  return days;
}

/** Whether anything at all happened on these days, spending or not. */
export function hasPayments(rows: readonly TimelineRow[], days: readonly WeekDay[]): boolean {
  const keys = new Set(days.map((d) => dayKey(d.date)));
  return rows.some((r) => keys.has(dayKey(new Date(r.occurredAt))));
}

/**
 * Where the week chart's day total sits: centred over its bar, but kept inside the
 * chart so Sunday's and Saturday's labels line up with the edge instead of being cut.
 */
export function labelLeft(index: number, chartWidth: number, gap: number, labelWidth: number, days = 7): number {
  const column = (chartWidth - gap * (days - 1)) / days;
  const centre = index * (column + gap) + column / 2;
  return Math.min(Math.max(0, centre - labelWidth / 2), Math.max(0, chartWidth - labelWidth));
}

/** Every payment on the day of `date` (newest first, as given), and what was spent that day. */
export function dayPayments(rows: readonly TimelineRow[], date: Date): { rows: TimelineRow[]; spent: number } {
  const key = dayKey(date);
  const list = rows.filter((r) => dayKey(new Date(r.occurredAt)) === key);
  return { rows: list, spent: list.reduce((sum, r) => (isSpending(r) ? sum + r.amount : sum), 0) };
}
