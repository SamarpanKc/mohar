// What a card payment in another currency cost in rupees. The bank's SMS doesn't say, but
// the rupees you loaded onto the card just before it do. Pure, so tests run it directly.
export type Load = { at: number; amount: number };
/** `amount` in minor units of the card's currency. */
export type Charge = { at: number; amount: number };

const DAY = 86_400_000;
/** Loads this close to the usual rate were made for that payment. */
const TOLERANCE = 0.03;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The load made for this payment: the latest one in the day before it, with no other payment in between. */
function loadFor(charge: Charge, loads: readonly Load[], charges: readonly Charge[]): Load | null {
  const before = loads.filter((l) => l.at <= charge.at && charge.at - l.at <= DAY).sort((a, b) => b.at - a.at)[0];
  if (!before) return null;
  return charges.some((c) => c.at >= before.at && c.at < charge.at) ? null : before;
}

/**
 * Rupees (minor units) for `charge`. When its load fits the usual rate of all your loads,
 * that load is the cost. Otherwise (a bigger top-up, or money left from before) it is an
 * estimate at the usual rate, in whole rupees. Null when no load was ever followed by a payment.
 */
export function rupeesFor(charge: Charge, loads: readonly Load[], charges: readonly Charge[]): { amount: number; estimated: boolean } | null {
  const rates = charges.flatMap((c) => {
    const load = loadFor(c, loads, charges);
    return load ? [load.amount / c.amount] : [];
  });
  if (rates.length === 0) return null;
  const usual = median(rates);
  const own = loadFor(charge, loads, charges);
  if (own && Math.abs(own.amount / charge.amount - usual) <= usual * TOLERANCE) return { amount: own.amount, estimated: false };
  return { amount: Math.max(100, Math.round((charge.amount * usual) / 100) * 100), estimated: true };
}
