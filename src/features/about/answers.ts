// "About you" answers and their rules. Pure, so tests run them directly.
import { bsToLocal, toBS } from '@/lib/bs';
import { currencyInfo } from '@/lib/currencies';

export type LifeStage = 'student' | 'working' | 'self_employed' | 'other';
export type Goal = 'track' | 'save' | 'split' | 'shop';
export type MoneyKind = 'bank' | 'wallet' | 'cash' | 'card';
export type IncomeBand = 'b1' | 'b2' | 'b3' | 'b4' | 'none';
export type Profession = 'it' | 'teaching' | 'finance' | 'health' | 'government' | 'business' | 'driving' | 'other';
export const PROFESSIONS: readonly Profession[] = ['it', 'teaching', 'finance', 'health', 'government', 'business', 'driving', 'other'];
const PROFESSION_OTHER_MAX = 40;

/** Only people who work are asked their field; students are not. */
export function asksProfession(stage: LifeStage | null | ''): boolean {
  return stage === 'working' || stage === 'self_employed';
}

/** "Other" typed in: single spaces, at most 40 characters, so counts stay readable. */
export function cleanProfessionOther(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, PROFESSION_OTHER_MAX);
}

export const MIN_AGE = 13;
const MAX_AGE = 120;

export type BirthDateInput = { calendar: 'bs' | 'ad'; year: number; month: number; day: number };
export type BirthDateResult = { ok: true; iso: string } | { ok: false; reason: 'invalid' | 'future' | 'tooYoung' | 'tooOld' };

const pad2 = (n: number) => String(n).padStart(2, '0');

/** The AD local date for a typed date, or null when that day doesn't exist (31 Feb, BS Jestha 33). */
function realDate({ calendar, year, month, day }: BirthDateInput): Date | null {
  if (![year, month, day].every(Number.isInteger) || month < 1 || month > 12 || day < 1 || day > 32) return null;
  if (calendar === 'ad') {
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }
  try {
    const date = bsToLocal(year, month, day);
    const back = toBS(date);
    return back.year === year && back.month === month && back.day === day ? date : null;
  } catch {
    return null;
  }
}

/** Date of birth from the three fields: a real day, not in the future, age 13 to 119. Stored in AD. */
export function birthDateFrom(input: BirthDateInput, today: Date): BirthDateResult {
  const date = realDate(input);
  if (!date) return { ok: false, reason: 'invalid' };
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (date > start) return { ok: false, reason: 'future' };
  const hadBirthday = start.getMonth() > date.getMonth() || (start.getMonth() === date.getMonth() && start.getDate() >= date.getDate());
  const age = start.getFullYear() - date.getFullYear() - (hadBirthday ? 0 : 1);
  if (age < MIN_AGE) return { ok: false, reason: 'tooYoung' };
  if (age >= MAX_AGE) return { ok: false, reason: 'tooOld' };
  return { ok: true, iso: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` };
}

/** A saved AD date of birth as the three fields, in BS or AD; empty when none is saved. */
export function birthFields(iso: string, calendar: 'bs' | 'ad'): { day: string; month: string; year: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return { day: '', month: '', year: '' };
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (calendar === 'ad') return { day: String(date.getDate()), month: String(date.getMonth() + 1), year: String(date.getFullYear()) };
  const bs = toBS(date);
  return { day: String(bs.day), month: String(bs.month), year: String(bs.year) };
}

const SOUTH_ASIA = ['NPR', 'INR'];
const WESTERN = ['USD', 'EUR', 'GBP', 'AUD', 'CAD'];

/** Monthly income bands in the user's money; null hides the question for other currencies. */
export function incomeBands(currency: string): { id: Exclude<IncomeBand, 'none'>; label: string }[] | null {
  const code = currency.toUpperCase();
  const steps = SOUTH_ASIA.includes(code) ? ['25K', '75K', '2L'] : WESTERN.includes(code) ? ['1K', '3K', '6K'] : null;
  if (!steps) return null;
  const { symbol } = currencyInfo(code);
  // "Rs 25K" has a space, "$1K" does not, like the rest of the app's amounts.
  const money = (value: string) => (symbol.length > 1 ? `${symbol} ${value}` : `${symbol}${value}`);
  return [
    { id: 'b1', label: `Under ${money(steps[0])}` },
    { id: 'b2', label: `${money(steps[0])}–${steps[1]}` },
    { id: 'b3', label: `${money(steps[1])}–${steps[2]}` },
    { id: 'b4', label: `${money(steps[2])}+` },
  ];
}

/** No bank or wallet means no bank SMS to read. */
export function skipsSms(kinds: readonly MoneyKind[]): boolean {
  return !kinds.includes('bank') && !kinds.includes('wallet');
}
