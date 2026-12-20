import type { LedgerKind } from '@/db/schema';

/** Which way the money went: you gave it to them, or you got it from them. */
export type MoneyWay = 'gave' | 'got';

export type PlannedEntry = { kind: Extract<LedgerKind, 'lent' | 'borrowed' | 'repayment'>; amount: number };

/**
 * Turns "You gave" / "You got" into People entries, given what they owe you now
 * (balance > 0: they owe you, < 0: you owe them). Money first pays off what is owed
 * the other way; anything over that is a new loan. Amounts are signed like
 * ledger_entries: + means they owe you more. Never returns a zero entry.
 */
export function planLedger(way: MoneyWay, amount: number, balance: number): PlannedEntry[] {
  if (!Number.isSafeInteger(amount) || amount <= 0) return [];
  const sign = way === 'gave' ? 1 : -1;
  // What you owe them (gave) or they owe you (got) before this money.
  const owedBack = Math.max(0, -sign * balance);
  const repaid = Math.min(amount, owedBack);
  const fresh = amount - repaid;
  const entries: PlannedEntry[] = [];
  if (repaid > 0) entries.push({ kind: 'repayment', amount: sign * repaid });
  if (fresh > 0) entries.push({ kind: way === 'gave' ? 'lent' : 'borrowed', amount: sign * fresh });
  return entries;
}

/** The balance after the money moves. */
export function balanceAfter(way: MoneyWay, amount: number, balance: number): number {
  return balance + (way === 'gave' ? amount : -amount);
}

/** The category for a payment that carries these entries: the bigger part decides. */
export function categoryNameFor(way: MoneyWay, entries: readonly PlannedEntry[]): string {
  const biggest = [...entries].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))[0];
  if (!biggest || biggest.kind !== 'repayment') return way === 'gave' ? 'Lending' : 'Borrowed money';
  return way === 'gave' ? 'Repayment paid' : 'Repayment received';
}

/**
 * The People entry a Quick add category makes with a person, or null when the
 * category has nothing to do with money between you (savings, shares and the like).
 */
export function ledgerForCategory(categoryName: string, amount: number): PlannedEntry | null {
  switch (categoryName) {
    case 'Lending':
      return { kind: 'lent', amount };
    case 'Repayment paid':
      return { kind: 'repayment', amount };
    case 'Borrowed money':
      return { kind: 'borrowed', amount: -amount };
    case 'Repayment received':
      return { kind: 'repayment', amount: -amount };
    default:
      return null;
  }
}

/** "2027-01-15" as a local day. */
export function dayFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}
