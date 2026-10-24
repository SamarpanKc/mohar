import { dayKey, formatDayHeader, type MonthRange } from '@/lib/calendar';

import type { TimelineRow } from './queries';

type Countable = Pick<TimelineRow, 'direction' | 'excluded' | 'amount' | 'occurredAt'> &
  Partial<Pick<TimelineRow, 'accountId'>>;

/** Spec §6: transfers and excluded_from_spending categories are not spending. */
export function isSpending(row: Countable): boolean {
  return row.direction === 'out' && row.excluded !== true;
}

export function isIncome(row: Countable): boolean {
  return row.direction === 'in' && row.excluded !== true;
}

/** Everything that left one of your accounts: spending, lending, transfers and card bills. */
export function isMoneyOut(row: Countable): boolean {
  if (row.direction === 'out') return true;
  // A transfer with no source account came in from outside (a wallet load received).
  return row.direction === 'transfer' && row.accountId !== null && row.accountId !== undefined;
}

/**
 * Inside the range, comparing instants: synced rows say "+00:00", phone rows "Z",
 * so text comparison is wrong at the month edges.
 */
export function inRange(occurredAt: string, range: Pick<MonthRange, 'start' | 'end'>): boolean {
  const at = Date.parse(occurredAt);
  return at >= range.start.getTime() && at < range.end.getTime();
}

export type MonthSummaryData = {
  /** Real spending: no transfers, lending or repayments. */
  spent: number;
  /** Real income, on the same rule. */
  received: number;
  /** Everything debited from your accounts. */
  moneyOut: number;
  /** Any payment at all this month (including excluded ones). */
  hasActivity: boolean;
};

export function monthSummary(rows: readonly Countable[], range: Pick<MonthRange, 'start' | 'end'>): MonthSummaryData {
  let spent = 0;
  let received = 0;
  let moneyOut = 0;
  let hasActivity = false;
  for (const row of rows) {
    if (!inRange(row.occurredAt, range)) continue;
    hasActivity = true;
    if (isSpending(row)) spent += row.amount;
    else if (isIncome(row)) received += row.amount;
    if (isMoneyOut(row)) moneyOut += row.amount;
  }
  return { spent, received, moneyOut, hasActivity };
}

const DUPLICATE_WINDOW = 3 * 60_000;
type Repeatable = Pick<TimelineRow, 'id' | 'accountId' | 'toAccountId' | 'direction' | 'amount' | 'occurredAt'>;

/**
 * Payments that look like one payment saved twice: same account, same way, same
 * amount, minutes apart (a bank sending both a card and an account SMS). Shown,
 * never deleted: two Rs 100 teas are real. `extra` is what the repeats add.
 */
export function possibleDuplicates(rows: readonly Repeatable[]): { ids: Set<string>; extra: number; count: number } {
  const groups = new Map<string, { id: string; at: number; amount: number }[]>();
  for (const row of rows) {
    const account = row.accountId ?? row.toAccountId;
    if (!account) continue;
    const key = `${account}|${row.direction}|${row.amount}`;
    const list = groups.get(key) ?? [];
    list.push({ id: row.id, at: Date.parse(row.occurredAt), amount: row.amount });
    groups.set(key, list);
  }
  const ids = new Set<string>();
  let extra = 0;
  let count = 0;
  for (const list of groups.values()) {
    list.sort((a, b) => a.at - b.at);
    for (let i = 1; i < list.length; i++) {
      if (list[i].at - list[i - 1].at > DUPLICATE_WINDOW) continue;
      ids.add(list[i - 1].id);
      ids.add(list[i].id);
      extra += list[i].amount;
      count += 1;
    }
  }
  return { ids, extra, count };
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
