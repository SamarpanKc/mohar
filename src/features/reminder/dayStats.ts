// Today's numbers for the evening reminder and the bell. Pure: the caller passes
// recent payments (at least the last 31 days) and how many need a look.
import { isSpending, possibleDuplicates } from '@/features/timeline/selectors';

import type { DayStats } from './reminderText';

const DAY = 86_400_000;
const USUAL_DAYS = 30;

type Row = Parameters<typeof isSpending>[0] & Parameters<typeof possibleDuplicates>[0][number];

export function statsFromRows(rows: readonly Row[], needsLook: number, now: Date): DayStats {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const since = today - USUAL_DAYS * DAY;
  let spentToday = 0;
  let paymentsToday = 0;
  let spentBefore = 0;
  const recent: Row[] = [];
  for (const row of rows) {
    const at = Date.parse(row.occurredAt);
    if (at >= today && at < today + DAY) {
      paymentsToday += 1;
      if (isSpending(row)) spentToday += row.amount;
      recent.push(row);
    } else if (at >= since && at < today) {
      if (isSpending(row)) spentBefore += row.amount;
      recent.push(row);
    }
  }
  return {
    spentToday,
    // Spread over the whole window, so a new user's first big day isn't "double your usual" of nothing.
    usualDay: Math.round(spentBefore / USUAL_DAYS),
    needsLook,
    duplicates: possibleDuplicates(recent).count,
    paymentsToday,
  };
}
