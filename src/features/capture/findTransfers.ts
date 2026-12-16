// Money you moved between your own accounts is not spending or income. These rules
// find SMS payments that are really transfers. Pure, so tests run it directly.
import type { AccountKind, TxnDirection, TxnSource } from '@/db/schema';

export type TxnLite = {
  id: string;
  accountId: string | null;
  toAccountId: string | null;
  direction: TxnDirection;
  amount: number;
  /** ms since epoch */
  at: number;
  partyName: string | null;
  source: TxnSource;
  needsReview: boolean;
};
export type AccountLite = { id: string; kind: AccountKind; name: string; institution: string | null };
export type TransferFix = {
  id: string;
  accountId: string | null;
  toAccountId: string | null;
  reason: 'ownName' | 'walletLoad' | 'pair';
};

const PAIR_WINDOW = 30 * 60_000;
/** A bank fee makes the two amounts differ, so those pairs must be almost at once, and the gap small. */
const FEE_WINDOW = 3 * 60_000;
const FEE_SHARE = 0.05;
const WALLETS = ['esewa', 'khalti', 'imepay', 'prabhupay'];

const squash = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
const words = (text: string) => text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1);

/** "SAMARPAN KC" or "Samarpan Kumar KC" is you when your name is "Samarpan KC". One-word names are too common to trust. */
export function isYourName(party: string | null, yourName: string): boolean {
  if (!party) return false;
  const mine = words(yourName);
  if (mine.length < 2) return false;
  if (squash(party) === squash(yourName)) return true;
  const theirs = new Set(words(party));
  return mine.every((w) => theirs.has(w));
}

/**
 * `all` re-checks every SMS payment (once, after an update); otherwise only those
 * still waiting for review, so a payment you corrected by hand is never flipped back.
 */
export function findTransfers(
  rows: readonly TxnLite[],
  accounts: readonly AccountLite[],
  yourName: string,
  /** `maxFee`: the most a bank takes for a transfer (minor units); 0 pairs equal amounts only. */
  options: { all: boolean; maxFee?: number },
): TransferFix[] {
  const eligible = (row: TxnLite) =>
    (row.source === 'sms' || row.source === 'import') && (options.all || row.needsReview) &&
    (row.direction === 'in' || row.direction === 'out');
  const fixes = new Map<string, TransferFix>();
  const outOf = (row: TxnLite, reason: TransferFix['reason'], to: string | null = null) =>
    fixes.set(row.id, { id: row.id, accountId: row.accountId, toAccountId: to, reason });
  // Received into an account from yourself: only where it went is known.
  const into = (row: TxnLite, reason: TransferFix['reason']) =>
    fixes.set(row.id, { id: row.id, accountId: null, toAccountId: row.accountId ?? row.toAccountId, reason });

  // 1. Paid to or received from your own name.
  for (const row of rows) {
    if (!eligible(row) || !isYourName(row.partyName, yourName)) continue;
    if (row.direction === 'out') outOf(row, 'ownName');
    else into(row, 'ownName');
  }

  // 2. A bank debit to eSewa, Khalti, IME Pay or Prabhu Pay tops up the wallet.
  for (const row of rows) {
    if (fixes.has(row.id) || !eligible(row) || row.direction !== 'out' || !row.partyName) continue;
    const wallet = squash(row.partyName);
    if (!WALLETS.includes(wallet)) continue;
    const yours = accounts.find((a) => a.kind === 'wallet' && squash(a.institution ?? a.name) === wallet);
    // When the wallet sent its own "loaded" SMS, that row adds the money; otherwise this one does.
    const walletSaidSo = yours && rows.some((r) => r.direction === 'transfer' && !r.accountId && r.toAccountId === yours.id &&
      r.amount === row.amount && Math.abs(r.at - row.at) <= PAIR_WINDOW);
    outOf(row, 'walletLoad', yours && !walletSaidSo ? yours.id : null);
  }

  // 3. The same amount leaves one of your accounts and arrives in another, minutes apart.
  //    Then the same again, less a small bank fee. The debit keeps its full amount, so balances stay right.
  const accountOf = (row: TxnLite) => row.accountId ?? row.toAccountId;
  const outs = rows.filter((r) => accountOf(r) && (r.direction === 'out' || (r.direction === 'transfer' && r.accountId && !r.toAccountId)));
  const ins = rows.filter((r) => accountOf(r) && (r.direction === 'in' || (r.direction === 'transfer' && !r.accountId)));
  const used = new Set<string>();
  const maxFee = options.maxFee ?? 0;
  const isFee = (out: TxnLite, inRow: TxnLite) => {
    const fee = out.amount - inRow.amount;
    return fee > 0 && fee <= maxFee && fee <= out.amount * FEE_SHARE && Math.abs(inRow.at - out.at) <= FEE_WINDOW;
  };
  const byTime = [...outs].sort((a, b) => a.at - b.at);
  // Equal pairs first, so a fee pair never takes a row that has an exact partner.
  const passes = [(out: TxnLite, inRow: TxnLite) => inRow.amount === out.amount, ...(maxFee > 0 ? [isFee] : [])];
  for (const matches of passes) for (const out of byTime) {
    // A wallet top-up that already adds the money to the wallet needs no partner.
    if (used.has(out.id) || fixes.get(out.id)?.toAccountId) continue;
    const match = ins
      .filter((inRow) => !used.has(inRow.id) && matches(out, inRow) && accountOf(inRow) !== accountOf(out) &&
        Math.abs(inRow.at - out.at) <= PAIR_WINDOW &&
        // Two different named people are two payments, not one move.
        !(out.partyName && inRow.partyName && squash(out.partyName) !== squash(inRow.partyName) &&
          !isYourName(out.partyName, yourName) && !isYourName(inRow.partyName, yourName)))
      .sort((a, b) => Math.abs(a.at - out.at) - Math.abs(b.at - out.at))[0];
    if (!match) continue;
    const outEditable = out.direction === 'out' && eligible(out);
    const inEditable = match.direction === 'in' && eligible(match);
    // Pair only when at least one side changes and neither side is a payment you already reviewed.
    if ((out.direction === 'out' && !outEditable) || (match.direction === 'in' && !inEditable)) continue;
    if (!outEditable && !inEditable) continue;
    used.add(out.id);
    used.add(match.id);
    if (outEditable && !fixes.has(out.id)) outOf(out, 'pair');
    if (inEditable && !fixes.has(match.id)) into(match, 'pair');
  }
  return [...fixes.values()];
}
