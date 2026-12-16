import type { AccountSummary } from '@/features/accounts/useAccounts';
import { shortAccountName } from '@/lib/accounts';
import { addDays, dayKey, formatShortDate, formatWeekdayShort, startOfDay, type MonthRange } from '@/lib/calendar';

import type { TimelineRow } from './queries';
import { guessCategory, inRange, isSpending } from './selectors';

const DAY_MS = 24 * 60 * 60 * 1000;

export type TimelineInsight = {
  category: string;
  total: number;
  previous: number;
  /** Rounded percent difference vs last month, or null when last month was 0. */
  percentChange: number | null;
  previousMonthName: string;
};

function categoryLabelOf(row: TimelineRow): string | null {
  const label = row.categoryName ?? guessCategory(row).label;
  return label && label !== 'Transfer' ? label : null;
}

/**
 * One-sentence spending insight for the timeline: picks this month's top category
 * and compares it against the previous month when available.
 */
export function timelineInsight(
  rows: readonly TimelineRow[],
  month: Pick<MonthRange, 'start' | 'end'>,
  previous: Pick<MonthRange, 'start' | 'end' | 'name'>,
): TimelineInsight | null {
  const totals = new Map<string, { total: number; previous: number }>();
  let monthSpendCount = 0;

  for (const row of rows) {
    if (!isSpending(row)) continue;
    const current = inRange(row.occurredAt, month);
    const before = inRange(row.occurredAt, previous);
    if (!current && !before) continue;
    if (current) monthSpendCount += 1;
    const category = categoryLabelOf(row);
    if (!category) continue;
    const entry = totals.get(category) ?? { total: 0, previous: 0 };
    if (current) entry.total += row.amount;
    else entry.previous += row.amount;
    totals.set(category, entry);
  }

  const ranked = [...totals.entries()]
    .filter(([, v]) => v.total > 0)
    .sort((a, b) => b[1].total - a[1].total);
  const top = ranked[0];
  if (!top) return null;

  const [category, { total, previous: prev }] = top;
  if (prev > 0) {
    return {
      category,
      total,
      previous: prev,
      percentChange: Math.round(((total - prev) / prev) * 100),
      previousMonthName: previous.name,
    };
  }
  if (monthSpendCount < 2) return null;
  return {
    category,
    total,
    previous: 0,
    percentChange: null,
    previousMonthName: previous.name,
  };
}

export type WeeklyStory = {
  spent: number;
  count: number;
  noSpendDays: number;
  rangeLabel: string;
  topCategory: { name: string; total: number } | null;
  busiestDay: { label: string; spent: number } | null;
};

/** On Sundays, summarises the 7-day week that just finished. Null on other days or when empty. */
export function weeklyStory(rows: readonly TimelineRow[], now: Date): WeeklyStory | null {
  if (now.getDay() !== 0) return null;
  const end = startOfDay(now);
  const start = addDays(end, -7);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return { key: dayKey(date), date, spent: 0 };
  });
  const byDay = new Map(days.map((d) => [d.key, d]));
  const byCat = new Map<string, number>();

  let spent = 0;
  let count = 0;
  for (const row of rows) {
    if (!isSpending(row)) continue;
    const at = new Date(row.occurredAt);
    if (at.getTime() < start.getTime() || at.getTime() >= end.getTime()) continue;
    spent += row.amount;
    count += 1;
    const bucket = byDay.get(dayKey(at));
    if (bucket) bucket.spent += row.amount;
    const cat = categoryLabelOf(row);
    if (cat) byCat.set(cat, (byCat.get(cat) ?? 0) + row.amount);
  }
  if (count === 0) return null;

  const noSpendDays = days.reduce((n, d) => (d.spent === 0 ? n + 1 : n), 0);
  const topEntry = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
  const busiest = [...days].sort((a, b) => b.spent - a.spent)[0];
  const lastDay = addDays(end, -1);

  return {
    spent,
    count,
    noSpendDays,
    rangeLabel: `${formatShortDate(start)} – ${formatShortDate(lastDay)}`,
    topCategory: topEntry ? { name: topEntry[0], total: topEntry[1] } : null,
    busiestDay: busiest && busiest.spent > 0 ? { label: formatWeekdayShort(busiest.date), spent: busiest.spent } : null,
  };
}

export type SpendStreak =
  | { kind: 'noSpendStreak'; days: number }
  | { kind: 'noSpendToday'; days: 1 }
  | { kind: 'noSpendWeek'; days: number }
  | { kind: 'tracking'; days: number };

/** No-spend streak/day pill, or weekly no-spend count / active tracking streak. */
export function spendStreak(rows: readonly TimelineRow[], now: Date): SpendStreak | null {
  const spentByDay = new Map<string, number>();
  const activeDays = new Set<string>();
  let earliestSpend = Infinity;
  let latestSpend = -Infinity;

  for (const row of rows) {
    const at = new Date(row.occurredAt);
    const t = at.getTime();
    if (!Number.isFinite(t)) continue;
    const key = dayKey(at);
    activeDays.add(key);
    if (isSpending(row)) {
      spentByDay.set(key, (spentByDay.get(key) ?? 0) + row.amount);
      const dayStart = startOfDay(at).getTime();
      if (dayStart < earliestSpend) earliestSpend = dayStart;
      if (dayStart > latestSpend) latestSpend = dayStart;
    }
  }
  if (!Number.isFinite(earliestSpend)) return null;

  const today = startOfDay(now);
  const todayKey = dayKey(today);
  const spentToday = (spentByDay.get(todayKey) ?? 0) > 0;

  if (!spentToday) {
    // Only show a no-spend streak when the user has been active recently.
    if (today.getTime() - latestSpend > 14 * DAY_MS) return null;
    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const d = addDays(today, -i);
      if (d.getTime() < earliestSpend) break;
      if ((spentByDay.get(dayKey(d)) ?? 0) > 0) break;
      streak += 1;
    }
    if (streak >= 2) return { kind: 'noSpendStreak', days: streak };
    return { kind: 'noSpendToday', days: 1 };
  }

  let noSpendInWeek = 0;
  for (let i = 1; i < 7; i++) {
    const d = addDays(today, -i);
    if (d.getTime() < earliestSpend) break;
    if ((spentByDay.get(dayKey(d)) ?? 0) === 0) noSpendInWeek += 1;
  }
  if (noSpendInWeek >= 1) return { kind: 'noSpendWeek', days: noSpendInWeek };

  let tracked = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i);
    if (!activeDays.has(dayKey(d))) break;
    tracked += 1;
  }
  if (tracked >= 2) return { kind: 'tracking', days: tracked };
  return null;
}

export type ThinPrompt =
  | { id: 'balance'; accountName: string; kind: 'bank' | 'wallet' | 'card' }
  | { id: 'payees'; count: number; firstPaymentId: string }
  | { id: 'cash' };

/**
 * Actionable setup prompts shown inside the timeline list while history is still thin
 * (fewer than 8 payments or fewer than 3 days of activity).
 */
export function thinDataPrompts(
  rows: readonly TimelineRow[],
  accounts: readonly AccountSummary[],
): ThinPrompt[] {
  if (rows.length === 0) return [];
  const days = new Set(rows.map((r) => dayKey(new Date(r.occurredAt))));
  if (rows.length >= 8 && days.size >= 3) return [];

  const prompts: ThinPrompt[] = [];

  const unanchored = accounts.find((a) => a.account.kind !== 'cash' && a.source.kind === 'sum');
  if (unanchored) {
    prompts.push({
      id: 'balance',
      accountName: shortAccountName(unanchored.account.name),
      kind: unanchored.account.kind === 'wallet' ? 'wallet' : unanchored.account.kind === 'card' ? 'card' : 'bank',
    });
  }

  const unnamed = rows.filter((r) => !r.partyName && r.direction !== 'transfer');
  if (unnamed.length > 0) {
    prompts.push({
      id: 'payees',
      count: Math.min(unnamed.length, 3),
      firstPaymentId: unnamed[0].id,
    });
  }

  if (rows.length < 5 && !rows.some((r) => r.accountKind === 'cash')) {
    prompts.push({ id: 'cash' });
  }

  return prompts;
}
