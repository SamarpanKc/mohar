// Privacy-safe local counts for review quality. Stored only on this phone in
// `settings` (`review_metrics`); no merchant names, amounts or SMS text.
import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { settings } from '@/db/schema';

const METRICS_KEY = 'review_metrics';
const MAX_DURATIONS = 20;

export type ReviewMetricsData = {
  smsTotal: number;
  smsAutoFiled: number;
  decisionsTotal: number;
  overridesTotal: number;
  clearDurationsMs: number[];
};

export type ReviewMetricsSummary = ReviewMetricsData & {
  /** 0..1 fraction of new SMS auto-filed (target >= 0.70). */
  autoFiledRate: number;
  /** 0..1 fraction of decisions overridden or undone (target < 0.05). */
  overrideRate: number;
  /** Median ms taken to clear the review queue, or null if never cleared. */
  medianClearMs: number | null;
};

const EMPTY: ReviewMetricsData = {
  smsTotal: 0,
  smsAutoFiled: 0,
  decisionsTotal: 0,
  overridesTotal: 0,
  clearDurationsMs: [],
};

function readRaw(): ReviewMetricsData {
  try {
    const row = db.select().from(settings).where(eq(settings.key, METRICS_KEY)).get();
    if (!row || typeof row.value !== 'object' || row.value === null) return { ...EMPTY, clearDurationsMs: [] };
    const v = row.value as Partial<ReviewMetricsData>;
    return {
      smsTotal: typeof v.smsTotal === 'number' ? v.smsTotal : 0,
      smsAutoFiled: typeof v.smsAutoFiled === 'number' ? v.smsAutoFiled : 0,
      decisionsTotal: typeof v.decisionsTotal === 'number' ? v.decisionsTotal : 0,
      overridesTotal: typeof v.overridesTotal === 'number' ? v.overridesTotal : 0,
      clearDurationsMs: Array.isArray(v.clearDurationsMs)
        ? v.clearDurationsMs.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        : [],
    };
  } catch {
    return { ...EMPTY, clearDurationsMs: [] };
  }
}

function writeRaw(next: ReviewMetricsData): void {
  try {
    db.insert(settings)
      .values({ key: METRICS_KEY, value: next })
      .onConflictDoUpdate({ target: settings.key, set: { value: next } })
      .run();
  } catch {
    // Ignore when running against partial mocks without the settings table.
  }
}

const NEW_SMS_MS = 86_400_000;

/** Counts only SMS that just arrived, so the 90-day import doesn't skew the auto-filed rate. */
export function recordSmsMetric(autoFiled: boolean, receivedAt: number): void {
  if (Date.now() - receivedAt > NEW_SMS_MS) return;
  const cur = readRaw();
  cur.smsTotal += 1;
  if (autoFiled) cur.smsAutoFiled += 1;
  if (autoFiled) cur.decisionsTotal += 1;
  writeRaw(cur);
}

export function recordDecisionMetric(count = 1, wasOverride = false): void {
  const cur = readRaw();
  cur.decisionsTotal += Math.max(1, count);
  if (wasOverride) cur.overridesTotal += 1;
  writeRaw(cur);
}

export function recordOverrideMetric(count = 1): void {
  const cur = readRaw();
  cur.overridesTotal += Math.max(1, count);
  writeRaw(cur);
}

export function recordQueueClearedMetric(durationMs: number): void {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return;
  const cur = readRaw();
  cur.clearDurationsMs = [...cur.clearDurationsMs, Math.round(durationMs)].slice(-MAX_DURATIONS);
  writeRaw(cur);
}

export function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function readReviewMetrics(): ReviewMetricsSummary {
  const cur = readRaw();
  return {
    ...cur,
    autoFiledRate: cur.smsTotal > 0 ? cur.smsAutoFiled / cur.smsTotal : 0,
    overrideRate: cur.decisionsTotal > 0 ? cur.overridesTotal / cur.decisionsTotal : 0,
    medianClearMs: medianOf(cur.clearDurationsMs),
  };
}
