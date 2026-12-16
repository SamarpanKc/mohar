import { dayKey, formatDayHeader, type MonthRange } from '@/lib/calendar';

import type { TimelineRow } from './queries';

type Countable = Pick<TimelineRow, 'direction' | 'excluded' | 'amount' | 'occurredAt'> &
  Partial<Pick<TimelineRow, 'accountId'>>;

/** Spec §6: transfers and excluded_from_spending categories are not spending. */
export function isSpending(row: Countable): boolean {
  return row.direction === 'out' && row.excluded !== true;
}

export function isIncome(row: Countable): boolean {
  return row.direction === 'in' && row.excluded !== true;
}

/** Everything that left one of your accounts: spending, lending, transfers and card bills. */
export function isMoneyOut(row: Countable): boolean {
  if (row.direction === 'out') return true;
  // A transfer with no source account came in from outside (a wallet load received).
  return row.direction === 'transfer' && row.accountId !== null && row.accountId !== undefined;
}

/**
 * Inside the range, comparing instants: synced rows say "+00:00", phone rows "Z",
 * so text comparison is wrong at the month edges.
 */
export function inRange(occurredAt: string, range: Pick<MonthRange, 'start' | 'end'>): boolean {
  const at = Date.parse(occurredAt);
  return at >= range.start.getTime() && at < range.end.getTime();
}

export type MonthSummaryData = {
  /** Real spending: no transfers, lending or repayments. */
  spent: number;
  /** Real income, on the same rule. */
  received: number;
  /** Everything debited from your accounts. */
  moneyOut: number;
  /** Any payment at all this month (including excluded ones). */
  hasActivity: boolean;
};

export function monthSummary(rows: readonly Countable[], range: Pick<MonthRange, 'start' | 'end'>): MonthSummaryData {
  let spent = 0;
  let received = 0;
  let moneyOut = 0;
  let hasActivity = false;
  for (const row of rows) {
    if (!inRange(row.occurredAt, range)) continue;
    hasActivity = true;
    if (isSpending(row)) spent += row.amount;
    else if (isIncome(row)) received += row.amount;
    if (isMoneyOut(row)) moneyOut += row.amount;
  }
  return { spent, received, moneyOut, hasActivity };
}

const DUPLICATE_WINDOW = 3 * 60_000;
type Repeatable = Pick<TimelineRow, 'id' | 'accountId' | 'toAccountId' | 'direction' | 'amount' | 'occurredAt'>;

/**
 * Payments that look like one payment saved twice: same account, same way, same
 * amount, minutes apart (a bank sending both a card and an account SMS). Shown,
 * never deleted: two Rs 100 teas are real. `extra` is what the repeats add.
 */
export function possibleDuplicates(rows: readonly Repeatable[]): { ids: Set<string>; extra: number; count: number } {
  const groups = new Map<string, { id: string; at: number; amount: number }[]>();
  for (const row of rows) {
    const account = row.accountId ?? row.toAccountId;
    if (!account) continue;
    const key = `${account}|${row.direction}|${row.amount}`;
    const list = groups.get(key) ?? [];
    list.push({ id: row.id, at: Date.parse(row.occurredAt), amount: row.amount });
    groups.set(key, list);
  }
  const ids = new Set<string>();
  let extra = 0;
  let count = 0;
  for (const list of groups.values()) {
    list.sort((a, b) => a.at - b.at);
    for (let i = 1; i < list.length; i++) {
      if (list[i].at - list[i - 1].at > DUPLICATE_WINDOW) continue;
      ids.add(list[i - 1].id);
      ids.add(list[i].id);
      extra += list[i].amount;
      count += 1;
    }
  }
  return { ids, extra, count };
}

export type FeedItem =
  | { type: 'header'; key: string; label: string; spent: number; count: number }
  | { type: 'day'; key: string; rows: TimelineRow[] };

/** Day headers and day cards, newest first. Rows must already be newest first. */
export function buildFeed(rows: readonly TimelineRow[], now: Date): FeedItem[] {
  const items: FeedItem[] = [];
  let currentKey: string | null = null;
  let header: Extract<FeedItem, { type: 'header' }> | null = null;
  let day: Extract<FeedItem, { type: 'day' }> | null = null;

  for (const row of rows) {
    const when = new Date(row.occurredAt);
    const key = dayKey(when);
    if (key !== currentKey || !header || !day) {
      currentKey = key;
      header = { type: 'header', key: `h-${key}`, label: formatDayHeader(when, now), spent: 0, count: 0 };
      day = { type: 'day', key: `d-${key}`, rows: [] };
      items.push(header, day);
    }
    day.rows.push(row);
    header.count += 1;
    if (isSpending(row)) header.spent += row.amount;
  }
  return items;
}

export type RowFallbackLabels = {
  unknownPayee: string;
  unsorted?: string;
  /** Lists pass these so a payment with no payee reads "Paid", with its bank on the second line. */
  unnamed?: { out: string; in: string };
  paidFrom: (account: string) => string;
  receivedIn: (account: string) => string;
  movedFrom: (account: string) => string;
  movedTo: (account: string) => string;
  methods: { qr: string; card: string; transfer: string; atm: string };
};

type RowDisplayInput = {
  partyName: string | null;
  partyKind?: TimelineRow['partyKind'];
  categoryName: string | null;
  categoryIcon?: string | null;
  direction: TimelineRow['direction'];
  paymentMethod?: TimelineRow['paymentMethod'];
  unsorted?: boolean;
  /** Null on a transfer that came in: the account shown is where it went. */
  accountId?: string | null;
  accountName: string | null;
  accountKind: TimelineRow['accountKind'];
  accountLast4: string | null;
};

const PARTY_CATEGORY_GUESSES: readonly [RegExp, string, string][] = [
  [/\b(?:cafe|coffee|java|restaurant|resturant|momo|bakery|sweets|kitchen|hotel|tea|chiya|burger|pizza|kfc|foodmandu|bhojdeal|bar|grill|diner|canteen)\b/i, 'Food & drinks', 'Coffee'],
  [/\b(?:bhat-?bhateni|big ?mart|salesberry|kirana|supermarket|mart|grocery|groceries|dairy|vegetable|fruits|bhandar|departmental)\b/i, 'Groceries', 'ShoppingBasket'],
  [/\b(?:pathao|in ?drive|tootle|yatayat|taxi|cab|bus|transport|ride)\b/i, 'Transport', 'Bus'],
  [/\b(?:petrol|diesel|fuel|oil|pump)\b/i, 'Fuel', 'Fuel'],
  [/\b(?:pharmacy|medical|medicos?|hospital|clinic|dental|lab|health|diagnostic)\b/i, 'Health', 'Heart'],
  [/\b(?:world ?link|vianet|subisu|dish ?home|ncell|ntc|nepal telecom|internet|telecom|isp|mobile)\b/i, 'Mobile & internet', 'Smartphone'],
  [/\b(?:nea|electricity|kukl|khanepani|water|utility|utilities)\b/i, 'Bills & utilities', 'Zap'],
  [/\b(?:school|college|university|academy|institute|tuition|campus)\b/i, 'Education', 'GraduationCap'],
  [/\b(?:netflix|spotify|youtube|google ?(?:one|play|storage)|icloud|apple\.com|itunes|chatgpt|openai|anthropic|claude\.ai|canva|prime ?video|amazon ?prime|subscription)\b/i, 'Digital subscriptions', 'Repeat'],
  [/\b(?:cinema|qfx|movie|gaming|club)\b/i, 'Entertainment', 'Clapperboard'],
  [/\b(?:air|airlines?|flight|travel|tours|resort|booking)\b/i, 'Travel', 'Plane'],
  [/\b(?:salon|parlou?r|spa|barber|beauty|cosmetic)\b/i, 'Personal care', 'Sparkles'],
  [/\b(?:daraz|sastodeal|store|stores|shop|pasal|traders?|trading|fancy|boutique|fashion|shoes|electronics|enterprises?|hardware|furniture)\b/i, 'Shopping', 'ShoppingBag'],
];

/**
 * Category label and icon for a row: uses the saved category when present, else
 * guesses from the payee, direction and account so rows don't fall back to "?".
 * `sure` is false for the catch-all label, which says nothing about the payee.
 */
export function guessCategory(row: RowDisplayInput): { label: string | null; icon: string; sure: boolean } {
  if (row.categoryName) return { label: row.categoryName, icon: row.categoryIcon ?? 'Tag', sure: true };
  if (row.direction === 'transfer') return { label: 'Transfer', icon: 'ArrowLeftRight', sure: true };
  if (row.partyName) {
    const hit = PARTY_CATEGORY_GUESSES.find(([pattern]) => pattern.test(row.partyName as string));
    if (hit) return { label: hit[1], icon: hit[2], sure: true };
  }
  if (row.direction === 'in') return { label: null, icon: 'ArrowDownLeft', sure: false };
  if (row.partyName) return { label: 'Shopping', icon: 'Store', sure: false };
  if (row.accountKind === 'wallet') return { label: null, icon: 'Wallet', sure: false };
  if (row.accountKind === 'cash') return { label: null, icon: 'Banknote', sure: false };
  if (row.accountKind === 'card' || row.paymentMethod === 'card') return { label: null, icon: 'Receipt', sure: false };
  return { label: null, icon: 'Landmark', sure: false };
}

/** Concise payment method ("QR", "Card", "Transfer", "ATM"), saved or inferred when confident. */
export function methodLabel(
  row: Pick<RowDisplayInput, 'paymentMethod' | 'direction' | 'accountKind' | 'partyKind'>,
  methods: RowFallbackLabels['methods'],
): string | null {
  if (row.paymentMethod === 'qr') return methods.qr;
  if (row.paymentMethod === 'card') return methods.card;
  if (row.paymentMethod === 'atm') return methods.atm;
  if (row.paymentMethod === 'transfer') return methods.transfer;
  if (row.paymentMethod === 'wallet' || row.paymentMethod === 'cash') return null;
  if (row.direction === 'transfer') return methods.transfer;
  if (row.accountKind === 'card') return methods.card;
  if (row.partyKind === 'person' && row.accountKind === 'bank') return methods.transfer;
  return null;
}

/**
 * Title, second-line details ("10:42 am · QR · Nabil"), category guess and icon
 * for a payment row without repeating the bank or category name.
 */
export function rowDisplay(
  row: RowDisplayInput,
  shortAccount: string | null,
  labels: RowFallbackLabels,
  time?: string | null,
): { title: string; meta: string; categoryTag: string | null; icon: string } {
  const guess = guessCategory(row);
  const method = methodLabel(row, labels.methods);

  let title: string;
  let accountInTitle = false;
  let unnamed = false;
  if (row.partyName) {
    title = row.partyName;
  } else if (row.categoryName) {
    title = row.categoryName;
  } else if (labels.unnamed && shortAccount && row.direction !== 'transfer') {
    unnamed = true;
    title = row.direction === 'in' ? labels.unnamed.in : labels.unnamed.out;
  } else if (shortAccount) {
    accountInTitle = true;
    title =
      row.direction === 'in'
        ? labels.receivedIn(shortAccount)
        : row.direction === 'transfer'
          ? row.accountId === null ? labels.movedTo(shortAccount) : labels.movedFrom(shortAccount)
          : labels.paidFrom(shortAccount);
  } else {
    title = labels.unknownPayee;
  }

  const tail = (row.accountKind === 'bank' || row.accountKind === 'card') && row.accountLast4 ? `••${row.accountLast4}` : null;
  const accountPart = accountInTitle ? tail : unnamed ? [shortAccount, tail].filter(Boolean).join(' ') : shortAccount;
  const methodPart = method && method !== title ? method : null;
  const meta = [time || null, methodPart, accountPart].filter(Boolean).join(' · ');
  const rawCategoryTag = row.unsorted && !row.categoryName ? (labels.unsorted ?? 'Unsorted') : guess.label;
  const categoryTag = rawCategoryTag && rawCategoryTag !== title && rawCategoryTag !== methodPart ? rawCategoryTag : null;

  return { title, meta, categoryTag, icon: guess.icon };
}
