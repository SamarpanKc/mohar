// SQL GROUP BY live query for the review screen and timeline sort banner.
// Groups unreviewed rows inside SQLite so JS never scans all rows on render.
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';

import { db } from '@/db/client';
import {
  accounts,
  categories,
  categoryRules,
  counterparties,
  transactions,
  type AccountKind,
  type Category,
  type HueName,
  type PartyKind,
  type PaymentMethod,
} from '@/db/schema';
import { guessCategory, methodLabel } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { shortAccountName } from '@/lib/accounts';
import { monthRange } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';

import {
  BAND_HIGH,
  BAND_LOW,
  amountBand,
  classifyConfidence,
  compareReviewGroups,
  computeReviewKey,
  groupHint,
  hasHighVariance,
  topGroupsCoverage,
  type ConfidenceTier,
} from './keys';

const groupedReviewQuery = db
  .select({
    groupKey: sql<string>`coalesce(${transactions.review_key}, 'row:' || ${transactions.id})`,
    reviewKey: transactions.review_key,
    count: sql<number>`count(*)`,
    totalAmount: sql<number>`sum(${transactions.amount})`,
    minAmount: sql<number>`min(${transactions.amount})`,
    maxAmount: sql<number>`max(${transactions.amount})`,
    latestAt: sql<string>`max(${transactions.occurred_at})`,
    earliestAt: sql<string>`min(${transactions.occurred_at})`,
    /** Rows leaveOlderUnsorted would clear, counted one by one: a group can hold old and new payments. */
    olderCount: sql<number>`sum(case when ${transactions.occurred_at} < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days') then 1 else 0 end)`,
    idsCsv: sql<string>`group_concat(${transactions.id})`,
    direction: transactions.direction,
    paymentMethod: transactions.payment_method,
    merchantCode: transactions.merchant_code,
    partyId: transactions.counterparty_id,
    partyName: counterparties.name,
    partyKind: counterparties.kind,
    partyHue: counterparties.hue,
    accountId: sql<string | null>`coalesce(${transactions.account_id}, ${transactions.to_account_id})`,
    accountName: accounts.name,
    accountKind: accounts.kind,
    accountLast4: accounts.last4,
    hintCategoryId: sql<string | null>`max(${transactions.category_id})`,
    hintedCount: sql<number>`count(${transactions.category_id})`,
    hintCategories: sql<number>`count(distinct ${transactions.category_id})`,
  })
  .from(transactions)
  .leftJoin(counterparties, eq(transactions.counterparty_id, counterparties.id))
  .leftJoin(accounts, eq(sql`coalesce(${transactions.account_id}, ${transactions.to_account_id})`, accounts.id))
  .where(and(isNull(transactions.deleted_at), eq(transactions.needs_review, true), ne(transactions.direction, 'transfer')))
  .groupBy(sql`coalesce(${transactions.review_key}, 'row:' || ${transactions.id})`);

const categoriesQuery = db.select().from(categories).where(isNull(categories.deleted_at));
const rulesQuery = db.select().from(categoryRules).where(isNull(categoryRules.deleted_at));
const autoSortedCountQuery = db
  .select({ count: sql<number>`count(*)` })
  .from(transactions)
  .where(and(isNull(transactions.deleted_at), eq(transactions.auto_sorted, true), eq(transactions.needs_review, false)));

export type ReviewGroup = {
  key: string;
  ruleKey: string | null;
  tier: Exclude<ConfidenceTier, 'high'>;
  title: string;
  subtitle: string | null;
  count: number;
  totalAmount: number;
  minAmount: number;
  maxAmount: number;
  latestAt: string;
  earliestAt: string;
  paymentIds: string[];
  direction: 'in' | 'out';
  paymentMethod: PaymentMethod | null;
  merchantCode: string | null;
  partyId: string | null;
  partyName: string | null;
  partyKind: PartyKind | null;
  partyHue: HueName | null;
  accountId: string | null;
  accountLabel: string | null;
  highVariance: boolean;
  /** Backed by a rule, the payee's name or the SMS wording; null when nothing supports a guess. */
  suggested: Category | null;
  alternatives: Category[];
  icon: string;
};

function bandLabel(minor: number): string {
  const b = amountBand(minor);
  if (b === 'under300') return strings.review.bandUnder(formatMoney(BAND_LOW));
  if (b === '300to2000') return strings.review.bandMid(formatMoney(BAND_LOW), formatMoney(BAND_HIGH));
  return strings.review.bandOver(formatMoney(BAND_HIGH));
}

function accountDisplay(name: string | null, kind: AccountKind | null, last4: string | null): string | null {
  if (!name) return null;
  const short = shortAccountName(name);
  if ((kind === 'bank' || kind === 'card') && last4) return `${short} ••${last4}`;
  return short;
}

function suggestCategories(
  direction: 'in' | 'out',
  avgAmount: number,
  hintId: string | null,
  ruleCatId: string | null,
  guessedName: string | null,
  allCategories: readonly Category[],
): { suggested: Category | null; alternatives: Category[] } {
  const pool = allCategories.filter((c) => c.direction === direction && !c.excluded_from_spending);
  const findId = (id: string | null) => (id ? pool.find((c) => c.id === id) : undefined);
  const findName = (name: string | null) => (name ? pool.find((c) => c.name === name) : undefined);

  // The amount alone is not evidence: it only decides which plain chip comes first.
  const likelyName =
    direction === 'in'
      ? avgAmount >= 1_500_000
        ? 'Salary'
        : 'Business income'
      : avgAmount < 30_000
        ? 'Food & drinks'
        : avgAmount <= 200_000
          ? 'Groceries'
          : 'Shopping';

  const primary = findId(ruleCatId) ?? findId(hintId) ?? findName(guessedName) ?? null;

  const preferredOrder =
    direction === 'in'
      ? ['Salary', 'Business income', 'Refund & cashback', 'Remittance']
      : ['Food & drinks', 'Groceries', 'Shopping', 'Transport', 'Bills & utilities', 'Mobile & internet'];
  const ordered = [
    ...[findName(likelyName)].filter((c): c is Category => Boolean(c)),
    ...preferredOrder.map((n) => findName(n)).filter((c): c is Category => Boolean(c)),
    ...pool,
  ];
  const alternatives: Category[] = [];
  for (const c of ordered) {
    if (c.id === primary?.id || alternatives.some((a) => a.id === c.id)) continue;
    alternatives.push(c);
    if (alternatives.length >= (primary ? 3 : 4)) break;
  }
  return { suggested: primary, alternatives };
}

export function estimateSortDuration(groupCount: number): string {
  if (groupCount <= 4) return strings.review.underHalfMin;
  const mins = Math.max(1, Math.round((groupCount * 5) / 60));
  return strings.review.aboutMinutes(mins);
}

/** Pass the shared `useNow()`: a new Date on each render would build every group again. */
export function useReviewQueue(now: Date) {
  const g = useLiveQuery(groupedReviewQuery);
  const c = useLiveQuery(categoriesQuery);
  const r = useLiveQuery(rulesQuery);
  const auto = useLiveQuery(autoSortedCountQuery);

  const loading = g.updatedAt === undefined || c.updatedAt === undefined || r.updatedAt === undefined;
  const rulesByKey = new Map(r.data.map((rule) => [rule.key, rule]));
  const monthStartMs = monthRange(now).start.getTime();

  const built: ReviewGroup[] = [];
  let totalPayments = 0;
  let olderCount = 0;
  const allIds: string[] = [];

  for (const row of g.data) {
    const dir: 'in' | 'out' = row.direction === 'in' ? 'in' : 'out';
    const ids = row.idsCsv ? row.idsCsv.split(',').filter(Boolean) : [];
    totalPayments += row.count;
    allIds.push(...ids);
    olderCount += row.olderCount;

    const computedKey =
      row.reviewKey ??
      computeReviewKey({
        partyId: row.partyId,
        partyName: row.partyName,
        merchantCode: row.merchantCode,
        accountId: row.accountId,
        direction: dir,
        paymentMethod: row.paymentMethod,
        amount: row.minAmount,
      });
    const ruleKey = computedKey.startsWith('party:') ? null : computedKey;
    const rule = ruleKey ? rulesByKey.get(ruleKey) ?? null : null;

    const hintId = groupHint({
      count: row.count,
      hinted: row.hintedCount,
      categories: row.hintCategories,
      categoryId: row.hintCategoryId,
    });
    const guess = guessCategory({
      partyName: row.partyName,
      partyKind: row.partyKind,
      categoryName: null,
      direction: dir,
      paymentMethod: row.paymentMethod,
      accountName: row.accountName,
      accountKind: row.accountKind,
      accountLast4: row.accountLast4,
    });

    const confidence = classifyConfidence({
      direction: dir,
      rule,
      groupCount: row.count,
      partyKind: row.partyKind,
      hasCategoryGuess: row.hintCategoryId !== null || guess.sure,
      merchantCode: row.merchantCode,
      paymentMethod: row.paymentMethod,
      amount: Math.round(row.totalAmount / Math.max(1, row.count)),
    });
    // Still waiting although a rule covers it (filed at the next cleanup): show it, so the count can reach zero.
    const tier = confidence === 'low' ? 'low' : 'medium';

    const accLabel = accountDisplay(row.accountName, row.accountKind, row.accountLast4);
    const method = methodLabel(
      { paymentMethod: row.paymentMethod, direction: dir, accountKind: row.accountKind, partyKind: row.partyKind },
      strings.row.methods,
    );

    let title: string;
    let subtitle: string | null = null;
    if (row.partyName) {
      title = row.partyName;
      subtitle = [method, accLabel].filter(Boolean).join(' · ') || null;
    } else if (row.merchantCode) {
      title = accLabel ? `${accLabel} · ${strings.review.qrCodeLabel(row.merchantCode)}` : strings.review.qrCodeLabel(row.merchantCode);
    } else if (accLabel && row.count > 1) {
      // Forty payments from one bank say little; the amount range tells the groups apart.
      const band = bandLabel(Math.round(row.totalAmount / row.count));
      title = dir === 'in' ? strings.review.bandInto(band, accLabel) : strings.review.bandFrom(band, accLabel);
      subtitle = method;
    } else if (accLabel) {
      title = method ? `${accLabel} · ${method}` : accLabel;
    } else {
      title = strings.row.unknownPayee;
    }

    const avg = Math.round(row.totalAmount / Math.max(1, row.count));
    const { suggested, alternatives } = suggestCategories(dir, avg, hintId, rule?.category_id ?? null, guess.sure ? guess.label : null, c.data);

    built.push({
      key: computedKey,
      ruleKey,
      tier,
      title,
      subtitle,
      count: row.count,
      totalAmount: row.totalAmount,
      minAmount: row.minAmount,
      maxAmount: row.maxAmount,
      latestAt: row.latestAt,
      earliestAt: row.earliestAt,
      paymentIds: ids,
      direction: dir,
      paymentMethod: row.paymentMethod,
      merchantCode: row.merchantCode,
      partyId: row.partyId,
      partyName: row.partyName,
      partyKind: row.partyKind,
      partyHue: row.partyHue,
      accountId: row.accountId,
      accountLabel: accLabel,
      highVariance: hasHighVariance(row),
      suggested,
      alternatives,
      icon: suggested?.icon ?? guess.icon,
    });
  }

  built.sort((a, b) => compareReviewGroups(a, b, monthStartMs));
  const mediumGroups = built.filter((item) => item.tier === 'medium');
  const lowGroups = built.filter((item) => item.tier === 'low');
  const coverage = topGroupsCoverage(built.map((item) => item.count), 5);
  const autoSortedCount = auto.data[0]?.count ?? 0;

  return {
    loading,
    groups: built,
    mediumGroups,
    lowGroups,
    allCategories: c.data,
    totalPayments,
    allIds,
    olderCount,
    coverage,
    estimate: estimateSortDuration(built.length),
    autoSortedCount,
  };
}
