/**
 * "Safe to spend today", from one number you set: your monthly limit.
 * What is left of it this morning is shared equally over the days left, today included.
 * Today's share stays put all day, so it only goes down by what you spend.
 * It never goes above a normal day (limit ÷ days in the month): a quiet month should
 * leave something over, not tell you on the last day to spend it all.
 */
export type SafeToSpend = {
  /** ok: some of today's share is left. used: today's share is gone, the month is fine. reached: the limit is gone. */
  status: 'ok' | 'used' | 'reached';
  /** What is safe to spend now; never negative. */
  amount: number;
  limit: number;
  spentBeforeToday: number;
  spentToday: number;
  /** Today included. */
  daysLeft: number;
  /** Today's share, in whole major units. */
  perDay: number;
  /** What stays unspent this month if every day left uses its share; 0 unless you are ahead. */
  toSpare: number;
  /** The daily share from tomorrow if you stop now; 0 on the last day. */
  tomorrow: number;
  /** How far past the monthly limit you are; 0 when within it. */
  over: number;
  /** Your accounts hold less than today's share, so `amount` is what they hold. */
  cappedByBalance: boolean;
};

export function safeToSpend({ limit, spent, spentToday, daysLeft, totalDays, available, major }: {
  limit: number;
  /** This month, today included. */
  spent: number;
  spentToday: number;
  daysLeft: number;
  /** In the whole month. */
  totalDays: number;
  /** Confirmed money in your accounts, or null when not known. */
  available: number | null;
  /** Minor units in one major unit (100 paisa). */
  major: number;
}): SafeToSpend {
  const whole = (minor: number) => Math.floor(minor / major) * major;
  const normalDay = whole(limit / Math.max(1, totalDays));
  const share = (left: number, days: number) => (left > 0 && days > 0 ? Math.min(normalDay, whole(left / days)) : 0);
  const spentBeforeToday = spent - spentToday;
  const left = limit - spent;
  const perDay = share(limit - spentBeforeToday, daysLeft);
  const tomorrow = share(left, daysLeft - 1);
  const leftToday = Math.max(0, perDay - spentToday);
  const cappedByBalance = leftToday > 0 && available !== null && available < leftToday;
  return {
    status: leftToday > 0 ? 'ok' : left >= major ? 'used' : 'reached',
    amount: cappedByBalance ? Math.max(0, available) : leftToday,
    limit,
    spentBeforeToday,
    spentToday,
    daysLeft,
    perDay,
    tomorrow,
    toSpare: perDay === normalDay ? Math.max(0, whole(limit - spentBeforeToday - perDay * daysLeft)) : 0,
    over: Math.max(0, -left),
    cappedByBalance,
  };
}

/** Rounds up to two leading digits, so a suggestion reads like one a person would pick: 43,218 → 44,000. */
export function roundLimit(minor: number, major: number): number {
  const units = Math.ceil(minor / major);
  if (units <= 0) return 0;
  const step = 10 ** Math.max(0, String(units).length - 2);
  return Math.ceil(units / step) * step * major;
}

export type LimitSuggestion = { kind: 'lastMonth' | 'less' | 'pace'; amount: number };

/** Starting points from your own spending. Empty when there is too little to go on. */
export function limitSuggestions({ lastMonthSpent, average, daysSoFar, totalDays, major }: {
  /** Null when last month may be only half recorded. */
  lastMonthSpent: number | null;
  average: number;
  daysSoFar: number;
  totalDays: number;
  major: number;
}): LimitSuggestion[] {
  if (lastMonthSpent !== null && lastMonthSpent > 0) {
    const same = roundLimit(lastMonthSpent, major);
    const less = roundLimit(Math.round(lastMonthSpent * 0.9), major);
    return less < same ? [{ kind: 'lastMonth', amount: same }, { kind: 'less', amount: less }] : [{ kind: 'lastMonth', amount: same }];
  }
  if (daysSoFar >= 7 && average > 0) return [{ kind: 'pace', amount: roundLimit(average * totalDays, major) }];
  return [];
}
