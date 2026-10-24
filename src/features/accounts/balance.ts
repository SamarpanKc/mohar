// Account balance from anchors: the newest balance we know for sure, plus every
// payment after it. A known balance is either one the bank printed in an SMS
// (transactions.balance_after) or one you set (accounts.opening_balance at
// balance_as_of). With neither, it is opening_balance plus every payment. Pure.
import type { TxnDirection } from '@/db/schema';

export type Move = {
  id: string;
  accountId: string | null;
  toAccountId: string | null;
  direction: TxnDirection;
  amount: number;
  occurredAt: string;
  balanceAfter: number | null;
};
export type BalanceAccount = { id: string; opening_balance: number; balance_as_of: string | null };
export type BalanceSource =
  | { kind: 'sms'; at: Date }
  | { kind: 'you'; at: Date }
  /** Opening balance plus payments: nothing confirmed it yet. */
  | { kind: 'sum' };
export type Balance = {
  balance: number;
  source: BalanceSource;
  /**
   * The bank's latest balance minus what Mohar had added up to that SMS from the
   * anchor before it. Not 0: a payment is missing or counted twice. Null when
   * there was no earlier anchor to compare with.
   */
  gap: number | null;
};

/** What a payment does to this account's balance. */
export function effectOn(accountId: string, move: Move): number {
  let effect = 0;
  if (move.accountId === accountId) effect += move.direction === 'in' ? move.amount : -move.amount;
  if (move.direction === 'transfer' && move.toAccountId === accountId) effect += move.amount;
  return effect;
}

/** The account an SMS balance belongs to: the one the SMS was about. */
function anchorAccount(move: Move): string | null {
  return move.accountId ?? (move.direction === 'transfer' ? move.toAccountId : null);
}

type Anchor = { amount: number; at: number; moveId: string | null; kind: 'sms' | 'you' | 'sum' };

export function accountBalance(account: BalanceAccount, moves: readonly Move[]): Balance {
  const mine = moves
    .filter((move) => move.accountId === account.id || move.toAccountId === account.id)
    .map((move) => ({ move, at: Date.parse(move.occurredAt) }))
    .filter((item) => Number.isFinite(item.at))
    .sort((a, b) => a.at - b.at || (a.move.id < b.move.id ? -1 : 1));

  const setAt = account.balance_as_of ? Date.parse(account.balance_as_of) : NaN;
  const yours: Anchor = Number.isFinite(setAt)
    ? { amount: account.opening_balance, at: setAt, moveId: null, kind: 'you' }
    : { amount: account.opening_balance, at: -Infinity, moveId: null, kind: 'sum' };
  const anchors: Anchor[] = [yours];
  for (const { move, at } of mine) {
    if (move.balanceAfter !== null && anchorAccount(move) === account.id) {
      anchors.push({ amount: move.balanceAfter, at, moveId: move.id, kind: 'sms' });
    }
  }
  // Newest wins; on the same instant a balance you set beats the SMS (you saw both).
  anchors.sort((a, b) => a.at - b.at || (a.kind === 'you' ? 1 : b.kind === 'you' ? -1 : 0));
  const latest = anchors[anchors.length - 1];

  const after = (anchor: Anchor, until = Infinity, includeUntilId: string | null = null) => {
    let sum = anchor.amount;
    for (const { move, at } of mine) {
      if (move.id === anchor.moveId) continue;
      const past = at > anchor.at || (anchor.kind === 'sms' && at === anchor.at && move.id > (anchor.moveId ?? ''));
      const before = at < until || move.id === includeUntilId;
      if (past && before) sum += effectOn(account.id, move);
    }
    return sum;
  };

  let gap: number | null = null;
  if (latest.kind === 'sms' && anchors.length > 1) {
    const previous = anchors[anchors.length - 2];
    // A bare opening balance of 0 is not a known balance; nothing to compare.
    if (previous.kind !== 'sum' || previous.amount !== 0) {
      const expected = after(previous, latest.at, latest.moveId);
      gap = latest.amount - expected;
    }
  }

  return {
    balance: after(latest),
    source: latest.kind === 'sum' ? { kind: 'sum' } : { kind: latest.kind, at: new Date(latest.at) },
    gap: gap === 0 ? null : gap,
  };
}
