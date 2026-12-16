// Keypad input for Quick add. The amount is kept as typed text and only
// becomes minor units (through toMinor) on save.
import { currentCurrency, maxMinor, toMinor } from '@/lib/money';
import type { KeypadKey } from '@/ui';


/** Applies one key. Returns the same text when the key is not allowed. */
export function applyKey(text: string, key: KeypadKey): string {
  if (key === 'del') return text.slice(0, -1);

  const { exponent } = currentCurrency();
  if (key === '.') {
    if (exponent === 0 || text.includes('.')) return text;
    return text === '' ? '0.' : `${text}.`;
  }

  const [, decimals] = text.split('.');
  if (decimals !== undefined && decimals.length >= exponent) return text;

  // Leading zeros are removed: "0" then "5" is "5".
  const next = text === '0' ? key : text + key;
  const minor = toMinor(next);
  if (minor === null || minor > maxMinor()) return text;
  return next;
}

/** A saved amount as typed text: 45050 is "450.50", 45000 is "450". */
export function amountText(minor: number): string {
  const { exponent } = currentCurrency();
  const unit = 10 ** exponent;
  const rest = minor % unit;
  const whole = String((minor - rest) / unit);
  return rest === 0 ? whole : `${whole}.${String(rest).padStart(exponent, '0')}`;
}

export function amountPaisa(text: string): number {
  return toMinor(text) ?? 0;
}
