// Pure review logic: safe grouping keys, 3 confidence tiers, rule trust state
// machine, variance check, fixed-denominator progress ring, and group ordering.
import { nameKey } from '@/lib/parties';

export const TRUST_THRESHOLD = 3;

export type AmountBand = 'under300' | '300to2000' | 'over2000';

/** Band edges in minor units: under 300, 300 to 2,000, over 2,000. */
export const BAND_LOW = 30_000;
export const BAND_HIGH = 200_000;

export function amountBand(minor: number): AmountBand {
  const abs = Math.abs(minor);
  if (abs < BAND_LOW) return 'under300';
  if (abs <= BAND_HIGH) return '300to2000';
  return 'over2000';
}

export type ReviewKeyInput = {
  partyId?: string | null;
  partyName?: string | null;
  merchantCode?: string | null;
  accountId?: string | null;
  direction: 'in' | 'out' | 'transfer';
  paymentMethod?: string | null;
  amount: number;
};

/**
 * Grouping key priority:
 * 1. Payee (ID or normalized name)
 * 2. Fonepay / QR merchant ID or POS terminal code
 * 3. Account + method + amount band (so momo, groceries and rent never mix)
 */
export function computeReviewKey(input: ReviewKeyInput): string {
  const dir = input.direction === 'in' ? 'in' : 'out';
  if (input.partyId) return `party:${input.partyId}:${dir}`;
  const cleanParty = input.partyName ? nameKey(input.partyName) : '';
  if (cleanParty) return `party:${cleanParty}:${dir}`;
  const code = input.merchantCode?.trim().toUpperCase();
  if (code) return `mcode:${code}:${dir}`;
  const acc = input.accountId || 'noacc';
  const method = input.paymentMethod || 'any';
  return `band:${acc}:${dir}:${method}:${amountBand(input.amount)}`;
}

/** Rule key stored in `category_rules` for unnamed QR codes and account+method+band patterns. */
export function computeRuleKey(input: ReviewKeyInput): string | null {
  const key = computeReviewKey(input);
  return key.startsWith('party:') ? null : key;
}

export type RuleState = {
  category_id: string | null;
  hits: number;
  overrides: number;
};

/** A rule auto-files only after 3 consecutive matching choices; one override resets hits to 0. */
export function canAutoFileRule(rule: RuleState | null | undefined): boolean {
  return Boolean(rule && rule.category_id && rule.hits >= TRUST_THRESHOLD);
}

/** Next rule counters when the user chooses `categoryId` for a group/row matching this rule. */
export function nextRuleOnHit(
  existing: RuleState | null | undefined,
  categoryId: string,
): { category_id: string; hits: number; overrides: number; wasOverride: boolean } {
  if (!existing || !existing.category_id) {
    return { category_id: categoryId, hits: 1, overrides: existing?.overrides ?? 0, wasOverride: false };
  }
  if (existing.category_id === categoryId) {
    return { category_id: categoryId, hits: existing.hits + 1, overrides: existing.overrides, wasOverride: false };
  }
  // Choosing a different category overrides and demotes the previous rule.
  return { category_id: categoryId, hits: 1, overrides: existing.overrides + 1, wasOverride: true };
}

/** Next rule counters on Undo or when a single payment is re-categorised away from the rule. */
export function nextRuleOnOverride(existing: RuleState): { hits: number; overrides: number } {
  return { hits: 0, overrides: existing.overrides + 1 };
}

export type StoredRule = RuleState & { id: string; key: string; last_used: string | null };

/**
 * Two phones can each learn a rule for the same key before they sync. Every phone
 * must pick the same winner, so the lowest id is kept. It takes the latest choice;
 * if the copies disagree on the category, it goes back to a suggestion.
 */
export function ruleMerges(rules: readonly StoredRule[]): { keep: StoredRule; drop: string[] }[] {
  const byKey = new Map<string, StoredRule[]>();
  for (const rule of rules) byKey.set(rule.key, [...(byKey.get(rule.key) ?? []), rule]);
  const usedAt = (rule: StoredRule) => (rule.last_used ? Date.parse(rule.last_used) || 0 : 0);
  const merges: { keep: StoredRule; drop: string[] }[] = [];
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => (a.id < b.id ? -1 : 1));
    const latest = sorted.reduce((best, rule) => (usedAt(rule) > usedAt(best) ? rule : best));
    const agree = sorted.every((rule) => rule.category_id === latest.category_id);
    merges.push({
      keep: {
        id: sorted[0].id,
        key: latest.key,
        category_id: latest.category_id,
        hits: agree ? latest.hits : 0,
        overrides: Math.max(...sorted.map((rule) => rule.overrides)),
        last_used: latest.last_used,
      },
      drop: sorted.slice(1).map((rule) => rule.id),
    });
  }
  return merges;
}

export type ConfidenceTier = 'high' | 'medium' | 'low';

/**
 * Three confidence tiers:
 * - high: transfer, known payee default, or trusted 3-hit rule -> file silently
 * - medium: multi-payment group, person, merchant code, rule suggestion, or category guess -> batch card
 * - low: isolated single row with no guess -> single-row review
 */
export function classifyConfidence(input: {
  direction: 'in' | 'out' | 'transfer';
  partyDefaultCategoryId?: string | null;
  rule?: RuleState | null;
  groupCount?: number;
  partyKind?: string | null;
  hasCategoryGuess?: boolean;
  merchantCode?: string | null;
  paymentMethod?: string | null;
  amount: number;
}): ConfidenceTier {
  if (input.direction === 'transfer') return 'high';
  if (input.partyDefaultCategoryId) return 'high';
  if (canAutoFileRule(input.rule)) return 'high';

  if ((input.groupCount ?? 1) >= 2) return 'medium';
  if (input.partyKind === 'person') return 'medium';
  if (input.merchantCode) return 'medium';
  if (input.rule?.category_id) return 'medium';
  if (input.hasCategoryGuess) return 'medium';
  if (input.paymentMethod === 'qr' && amountBand(input.amount) === 'under300') return 'medium';
  return 'low';
}

/**
 * The category the SMS wording points to for a whole group: only when every guess in it
 * agrees and at least half of its payments have one. A stray guess says nothing about the rest.
 */
export function groupHint(stats: { count: number; hinted: number; categories: number; categoryId: string | null }): string | null {
  return stats.categories === 1 && stats.hinted * 2 >= stats.count ? stats.categoryId : null;
}

/** The newest payments in a group, shown on its card so you can recognise them. */
export function newestFirst<T extends { occurredAt: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

const THREE_WEEKS_MS = 21 * 86_400_000;

/** When a group's amounts or dates vary widely, offer "Not all the same? Split". */
export function hasHighVariance(stats: {
  count: number;
  minAmount: number;
  maxAmount: number;
  earliestAt: string;
  latestAt: string;
}): boolean {
  if (stats.count < 2) return false;
  const wideAmounts = stats.maxAmount >= Math.max(stats.minAmount * 2.5, stats.minAmount + 25_000);
  if (wideAmounts) return true;
  const span = Date.parse(stats.latestAt) - Date.parse(stats.earliestAt);
  return Number.isFinite(span) && span > THREE_WEEKS_MS && stats.maxAmount >= stats.minAmount * 1.6;
}

export type SortableGroup = {
  count: number;
  totalAmount: number;
  latestAt: string;
};

/** Orders groups by this month first, then by money (the total already is count × amount). */
export function compareReviewGroups(a: SortableGroup, b: SortableGroup, monthStartMs: number): number {
  const aThisMonth = Date.parse(a.latestAt) >= monthStartMs ? 1 : 0;
  const bThisMonth = Date.parse(b.latestAt) >= monthStartMs ? 1 : 0;
  if (aThisMonth !== bThisMonth) return bThisMonth - aThisMonth;
  const weightDiff = b.totalAmount - a.totalAmount;
  if (weightDiff !== 0) return weightDiff;
  return Date.parse(b.latestAt) - Date.parse(a.latestAt);
}

export type ReviewSession = {
  /** Fixed denominator captured when the session starts. */
  denominator: number;
  initialIds: ReadonlySet<string>;
};

export function createReviewSession(initialIds: readonly string[]): ReviewSession {
  return {
    denominator: initialIds.length,
    initialIds: new Set(initialIds),
  };
}

/**
 * Updates session progress against current unreviewed IDs.
 * - `denominator` never changes mid-session.
 * - Only payments there at the start count, so new SMS never move the ring back. Undo does.
 */
export function updateReviewSession(
  session: ReviewSession,
  currentIds: readonly string[],
): { session: ReviewSession; cleared: number; denominator: number; progress: number; done: boolean } {
  if (session.denominator === 0) {
    return { session, cleared: 0, denominator: 0, progress: currentIds.length === 0 ? 1 : 0, done: currentIds.length === 0 };
  }
  const currentSet = new Set(currentIds);
  let cleared = 0;
  for (const id of session.initialIds) {
    if (!currentSet.has(id)) cleared += 1;
  }
  const done = currentIds.length === 0;
  const progress = done ? 1 : Math.min(0.99, cleared / session.denominator);
  return { session, cleared, denominator: session.denominator, progress, done };
}

/** How much of the remaining queue the top `maxGroups` (up to 5) groups clear, as a rounded percentage. */
export function topGroupsCoverage(
  groupCounts: readonly number[],
  maxGroups = 5,
): { topCount: number; percent: number } | null {
  const total = groupCounts.reduce((s, n) => s + n, 0);
  if (total === 0 || groupCounts.length < 2) return null;
  const k = Math.min(maxGroups, groupCounts.length);
  const covered = groupCounts.slice(0, k).reduce((s, n) => s + n, 0);
  return { topCount: k, percent: Math.round((covered / total) * 100) };
}
