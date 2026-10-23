import { dayKey, formatDayHeader, type MonthRange } from '@/lib/calendar';

import type { TimelineRow } from './queries';

type Countable = Pick<TimelineRow, 'direction' | 'excluded' | 'amount' | 'occurredAt'>;

/** Spec §6: transfers and excluded_from_spending categories are not spending. */
export function isSpending(row: Countable): boolean {
  return row.direction === 'out' && row.excluded !== true;
}

export function isIncome(row: Countable): boolean {
  return row.direction === 'in' && row.excluded !== true;
}

export type MonthSummaryData = {
  spent: number;
  received: number;
  /** Any payment at all this month (including excluded ones). */
  hasActivity: boolean;
};

export function monthSummary(rows: readonly Countable[], range: Pick<MonthRange, 'start' | 'end'>): MonthSummaryData {
  const start = range.start.toISOString();
  const end = range.end.toISOString();
  let spent = 0;
  let received = 0;
  let hasActivity = false;
  for (const row of rows) {
    if (row.occurredAt < start || row.occurredAt >= end) continue;
    hasActivity = true;
    if (isSpending(row)) spent += row.amount;
    else if (isIncome(row)) received += row.amount;
  }
  return { spent, received, hasActivity };
}

export type FeedItem =
  | { type: 'header'; key: string; label: string; spent: number }
  | { type: 'day'; key: string; rows: TimelineRow[] };

/** Day headers and day cards, newest first. Rows must already be newest first. */
export function buildFeed(rows: readonly TimelineRow[], now: Date): FeedItem[] {
  const items: FeedItem[] = [];
  let currentKey: string | null = null;
  let header: Extract<FeedItem, { type: 'header' }> | null = null;
  let day: Extract<FeedItem, { type: 'day' }> | null = null;

  for (const row of rows) {
    const when = new Date(row.occurredAt);
    const key = dayKey(when);
    if (key !== currentKey || !header || !day) {
      currentKey = key;
      header = { type: 'header', key: `h-${key}`, label: formatDayHeader(when, now), spent: 0 };
      day = { type: 'day', key: `d-${key}`, rows: [] };
      items.push(header, day);
    }
    day.rows.push(row);
    if (isSpending(row)) header.spent += row.amount;
  }
  return items;
}
