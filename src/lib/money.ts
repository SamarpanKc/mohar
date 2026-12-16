// Money is integer minor units everywhere (paisa, cents; AGENTS.md). This file
// is the only place that turns minor units into text or text into minor units.
// The currency comes from Settings (default: the phone's region).
import { currencyInfo, type CurrencyInfo, type DigitGrouping } from './currencies';
import { deviceLocale, inNepal, resolveSeparators } from './locale';
import { getSettings } from './settings';

export type MoneyDirection = 'out' | 'in' | 'reduce';

export const MINUS = '−';
export const MASKED_DIGITS = '••,•••';
/** Largest single entry, in major units. */
export const MAX_MAJOR = 999_999_999;

export function currentCurrency(): CurrencyInfo {
  return currencyInfo(getSettings().currency);
}

/**
 * What an amount in your own currency shows as: converted when Settings shows
 * another currency and a rate is known, else unchanged. Rounded to the display
 * currency's minor unit.
 */
export function shown(minor: number): { minor: number; currency: CurrencyInfo; converted: boolean } {
  const base = currentCurrency();
  const { displayCurrency, fxRate } = getSettings();
  if (!displayCurrency || displayCurrency === base.code || !(fxRate > 0)) return { minor, currency: base, converted: false };
  const to = currencyInfo(displayCurrency);
  const value = Math.round((minor / 10 ** base.exponent) * fxRate * 10 ** to.exponent);
  return { minor: Number.isSafeInteger(value) ? value : 0, currency: to, converted: true };
}

export function maxMinor(currency: CurrencyInfo = currentCurrency()): number {
  return MAX_MAJOR * 10 ** currency.exponent;
}

/** "2614000" -> "26,14,000" (lakh) or "2,614,000" (standard). */
export function groupDigits(digits: string, grouping: DigitGrouping, separator: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let head = digits.slice(0, -3);
  const size = grouping === 'lakh' ? 2 : 3;
  const groups: string[] = [];
  while (head.length > size) {
    groups.unshift(head.slice(-size));
    head = head.slice(0, -size);
  }
  if (head.length > 0) groups.unshift(head);
  return [...groups, last3].join(separator);
}

const symbolAfterCache = new Map<string, boolean>();

/** Number separators: Nepal and South Asian lakh currencies always use "," and ".". */
function separatorsFor(currency: CurrencyInfo): { decimalSeparator: string; groupSeparator: string } {
  const locale = deviceLocale();
  if (inNepal(locale) || currency.grouping === 'lakh') {
    return { decimalSeparator: '.', groupSeparator: ',' };
  }
  return resolveSeparators(locale);
}

/** Whether the phone's language writes this currency after the number ("450 €"). */
function symbolAfter(currency: CurrencyInfo): boolean {
  const locale = deviceLocale();
  if (inNepal(locale) || currency.grouping === 'lakh') return false;
  const tag = locale.languageTag;
  const key = `${tag}|${currency.code}`;
  const hit = symbolAfterCache.get(key);
  if (hit !== undefined) return hit;
  let after = false;
  try {
    const sample = new Intl.NumberFormat(tag, { style: 'currency', currency: currency.code }).format(1);
    after = /^[\d\s  -]/.test(sample.trim().replace(/^[−-]/, ''));
  } catch {
    after = false;
  }
  symbolAfterCache.set(key, after);
  return after;
}

export type MoneyParts = {
  /** '', '+ ' or '− ' */
  sign: string;
  symbol: string;
  /** Symbol goes after the number in this locale. */
  symbolAfter: boolean;
  /** A space sits between symbol and number ("Rs 450", "450 €"; not "$450"). */
  spaced: boolean;
  /** Major units with grouping: '2,61,400' */
  integer: string;
  /** '.50' when minor units are non-zero, else '' */
  fraction: string;
};

function isSpaced(symbol: string, after: boolean): boolean {
  return after || /[A-Za-z]$/.test(symbol);
}

export function moneyParts(
  minor: number,
  direction: MoneyDirection = 'out',
  explicit?: CurrencyInfo,
): MoneyParts {
  // No currency given: an amount in your own currency, shown as Settings says.
  const view = explicit ? { minor, currency: explicit } : shown(minor);
  minor = view.minor;
  const currency = view.currency;
  if (!Number.isSafeInteger(minor)) throw new RangeError(`Money must be integer minor units, got ${minor}`);
  const { decimalSeparator, groupSeparator } = separatorsFor(currency);
  const factor = 10 ** currency.exponent;
  const abs = Math.abs(minor);
  const major = Math.floor(abs / factor);
  const rest = abs % factor;
  const after = symbolAfter(currency);
  return {
    sign: direction === 'in' ? '+ ' : direction === 'reduce' ? `${MINUS} ` : '',
    symbol: currency.symbol,
    symbolAfter: after,
    spaced: isSpaced(currency.symbol, after),
    integer: groupDigits(String(major), currency.grouping, groupSeparator),
    fraction: rest === 0 ? '' : `${decimalSeparator}${String(rest).padStart(currency.exponent, '0')}`,
  };
}

function join(p: MoneyParts, digits: string): string {
  const gap = p.spaced ? ' ' : '';
  return p.symbolAfter ? `${p.sign}${digits}${gap}${p.symbol}` : `${p.sign}${p.symbol}${gap}${digits}`;
}

/** NPR: 45000 -> "Rs 450", 26140000 -> "Rs 2,61,400"; USD in 8500000 -> "+ $85,000". */
export function formatMoney(
  minor: number,
  direction: MoneyDirection = 'out',
  currency?: CurrencyInfo,
): string {
  const p = moneyParts(minor, direction, currency);
  return join(p, `${p.integer}${p.fraction}`);
}

/** Short form for tight spots: 125000 -> "Rs 1.3K", 45000 -> "Rs 450". Whole units only. */
export function formatMoneyShort(amount: number, explicit?: CurrencyInfo): string {
  const view = explicit ? { minor: amount, currency: explicit } : shown(amount);
  const { minor, currency } = view;
  const p = moneyParts(minor, 'out', currency);
  const major = Math.round(Math.abs(minor) / 10 ** currency.exponent);
  if (major < 1000) return join(p, String(major));
  const { decimalSeparator } = separatorsFor(currency);
  const [value, unit] = major >= 1_000_000 ? [major / 1_000_000, 'M'] : [major / 1000, 'K'];
  const digits = (value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '')).replace('.', decimalSeparator);
  return join(p, digits + unit);
}

/** "Rs ••,•••" in the current currency. */
export function maskedMoney(currency: CurrencyInfo = shown(0).currency): string {
  return join(moneyParts(0, 'out', currency), MASKED_DIGITS);
}

/**
 * Parses typed text into minor units without floating point. Accepts group
 * commas/spaces, a "." decimal and a leading symbol. Null when invalid or when
 * there are more decimals than the currency has.
 */
export function toMinor(text: string, currency: CurrencyInfo = currentCurrency()): number | null {
  const cleaned = text.replace(/^[^\d.]*/, '').replace(/[,\s  ]/g, '');
  const match = /^(\d*)(?:\.(\d*))?$/.exec(cleaned);
  if (!match || cleaned === '' || cleaned === '.') return null;
  const decimals = match[2] ?? '';
  if (decimals.length > currency.exponent) return null;
  const major = match[1] === '' ? 0 : Number(match[1]);
  const minor = major * 10 ** currency.exponent + Number(decimals.padEnd(currency.exponent, '0') || '0');
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Spoken form for screen readers: "Rs 450 paid", "+ $85,000 received". */
export function moneyA11yLabel(minor: number, direction: MoneyDirection = 'out'): string {
  const text = formatMoney(minor, direction);
  if (direction === 'in') return `${text} received`;
  if (direction === 'reduce') return `${text} reduced`;
  return `${text} paid`;
}
