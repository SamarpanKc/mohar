// Showing amounts in another currency. Amounts stay saved in your own currency
// (AGENTS.md); only the text on screen is converted, at Nepal Rastra Bank's daily
// rate, kept in Settings so it still works offline.
import { fetchWithTimeout } from './network';
import { getSettings, updateSettings } from './settings';

const NRB = 'https://www.nrb.org.np/api/forex/v1/rates';
const DAY = 86_400_000;

type NrbRate = { currency?: { iso3?: string; unit?: number | string }; buy?: string | number; sell?: string | number };
type NrbAnswer = { data?: { payload?: { date?: string; rates?: NrbRate[] }[] } };

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Rupees for one unit of each currency, from the newest day NRB published, NPR included as 1. Pure. */
export function nprPerUnit(answer: NrbAnswer): { date: string; rates: Record<string, number> } | null {
  const days = answer.data?.payload ?? [];
  const latest = [...days].filter((d) => d.date && d.rates?.length).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  if (!latest?.rates) return null;
  const rates: Record<string, number> = { NPR: 1 };
  for (const r of latest.rates) {
    const code = r.currency?.iso3?.toUpperCase();
    const unit = Number(r.currency?.unit ?? 1);
    // The middle of buy and sell: what the money is worth, not what a bank charges.
    const mid = (Number(r.buy) + Number(r.sell)) / 2;
    if (code && unit > 0 && mid > 0) rates[code] = mid / unit;
  }
  return { date: latest.date ?? '', rates };
}

/** How many `to` for one `from`, or 0 when either is missing. Pure. */
export function crossRate(rates: Record<string, number>, from: string, to: string): number {
  const a = rates[from.toUpperCase()];
  const b = rates[to.toUpperCase()];
  return a && b ? a / b : 0;
}

/**
 * Fetches today's rate for the chosen display currency. Best effort: offline or
 * a failed answer keeps the last saved rate. Skipped when it is under a day old.
 */
export async function refreshDisplayRate(force = false): Promise<boolean> {
  const { currency, displayCurrency, fxFetchedAt } = getSettings();
  if (!displayCurrency || displayCurrency === currency) return false;
  if (!force && Date.now() - fxFetchedAt < DAY) return true;
  try {
    const today = new Date();
    const from = isoDay(new Date(today.getTime() - 7 * DAY));
    const res = await fetchWithTimeout(`${NRB}?from=${from}&to=${isoDay(today)}&per_page=10&page=1`);
    if (!res.ok) return false;
    const parsed = nprPerUnit((await res.json()) as NrbAnswer);
    const rate = parsed ? crossRate(parsed.rates, currency, displayCurrency) : 0;
    if (!parsed || rate <= 0) return false;
    await updateSettings({ fxRate: rate, fxDate: parsed.date, fxFetchedAt: Date.now() });
    return true;
  } catch {
    return false;
  }
}
