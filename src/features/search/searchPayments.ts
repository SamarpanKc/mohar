// Payment search: everything on the phone, matched as you type. Pure.
import { nameKey } from '@/lib/parties';

export type SearchFilter = 'all' | 'out' | 'in' | 'review';

export type Searchable = {
  amount: number;
  direction: string;
  needsReview: boolean;
  partyName: string | null;
  partyAliases: readonly string[] | null;
  categoryName: string | null;
  accountName: string | null;
  accountLast4: string | null;
  note: string | null;
};

// "450", "1,250", "Rs 1450", "NPR 99.50": an amount, not words.
const AMOUNT = /^(?:rs\.?|npr|nrs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)$/i;

const keep = (filter: SearchFilter, row: Searchable) =>
  filter === 'all' || (filter === 'in' ? row.direction === 'in'
    : filter === 'out' ? row.direction === 'out' || row.direction === 'transfer'
    : row.needsReview);

/**
 * Payments matching `query` and `filter`, in the order given (newest first). Words
 * match a payee under any saved spelling, a category, a bank or a note, every word
 * somewhere ("ram coffee"); punctuation and spacing don't matter ("bhat bhateni").
 * A number matches the amount in whole units, or an account's last digits.
 * Null when there is nothing to search for yet.
 */
export function searchPayments<T extends Searchable>(rows: readonly T[], query: string, filter: SearchFilter, exponent = 2): T[] | null {
  const q = query.trim();
  if (!q && filter === 'all') return null;
  const filtered = rows.filter((row) => keep(filter, row));
  if (!q) return filtered;

  const amount = AMOUNT.exec(q);
  if (amount) {
    const whole = Math.floor(Number(amount[1].replace(/,/g, '')));
    const digits = amount[1].replace(/\D/g, '');
    return filtered.filter((row) => Math.floor(row.amount / 10 ** exponent) === whole
      || (digits.length >= 3 && row.accountLast4 !== null && row.accountLast4.endsWith(digits)));
  }

  const words = q.toLowerCase().split(/\s+/);
  return filtered.filter((row) => {
    const fields = [row.partyName, ...(row.partyAliases ?? []), row.categoryName, row.accountName, row.note]
      .filter((f): f is string => Boolean(f));
    const plain = fields.map((f) => f.toLowerCase());
    const squashed = fields.map(nameKey);
    // Each word somewhere; also across spacing, so "bhat bhateni" finds "Bhatbhateni".
    const joined = nameKey(q);
    return words.every((w) => plain.some((f) => f.includes(w)))
      || (joined.length >= 3 && squashed.some((f) => f.includes(joined)));
  });
}

/** "12 payments · Rs 8,450 out · Rs 2,000 in" for the results. */
export function searchSummary(rows: readonly Searchable[]): { count: number; out: number; in: number } {
  let out = 0;
  let incoming = 0;
  for (const row of rows) {
    if (row.direction === 'in') incoming += row.amount;
    else out += row.amount;
  }
  return { count: rows.length, out, in: incoming };
}
