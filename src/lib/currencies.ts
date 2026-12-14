// Currency display rules. Amounts are always integer minor units (paisa, cents);
// `exponent` says how many of those make one major unit. Symbols are the ones
// people actually write locally, so the app feels at home in each country.

export type DigitGrouping = 'standard' | 'lakh';

export type CurrencyInfo = {
  code: string;
  symbol: string;
  /** Digits after the decimal point. JPY 0, most 2. */
  exponent: number;
  /** 'lakh' groups 12,34,567 (South Asia); 'standard' groups 1,234,567. */
  grouping: DigitGrouping;
};

const TABLE: Record<string, Partial<Omit<CurrencyInfo, 'code'>>> = {
  NPR: { symbol: 'Rs', grouping: 'lakh' },
  INR: { symbol: '₹', grouping: 'lakh' },
  BDT: { symbol: '৳', grouping: 'lakh' },
  PKR: { symbol: 'Rs' },
  LKR: { symbol: 'Rs' },
  BTN: { symbol: 'Nu', grouping: 'lakh' },
  USD: { symbol: '$' },
  CAD: { symbol: '$' },
  AUD: { symbol: '$' },
  NZD: { symbol: '$' },
  SGD: { symbol: '$' },
  HKD: { symbol: 'HK$' },
  EUR: { symbol: '€' },
  GBP: { symbol: '£' },
  CHF: { symbol: 'CHF' },
  SEK: { symbol: 'kr' },
  NOK: { symbol: 'kr' },
  DKK: { symbol: 'kr' },
  PLN: { symbol: 'zł' },
  CZK: { symbol: 'Kč' },
  HUF: { symbol: 'Ft' },
  TRY: { symbol: '₺' },
  RUB: { symbol: '₽' },
  UAH: { symbol: '₴' },
  JPY: { symbol: '¥', exponent: 0 },
  CNY: { symbol: '¥' },
  KRW: { symbol: '₩', exponent: 0 },
  TWD: { symbol: 'NT$' },
  THB: { symbol: '฿' },
  VND: { symbol: '₫', exponent: 0 },
  IDR: { symbol: 'Rp', exponent: 0 },
  MYR: { symbol: 'RM' },
  PHP: { symbol: '₱' },
  AED: { symbol: 'AED' },
  SAR: { symbol: 'SAR' },
  QAR: { symbol: 'QAR' },
  KWD: { symbol: 'KD', exponent: 3 },
  BHD: { symbol: 'BD', exponent: 3 },
  OMR: { symbol: 'OMR', exponent: 3 },
  ILS: { symbol: '₪' },
  EGP: { symbol: 'E£' },
  NGN: { symbol: '₦' },
  KES: { symbol: 'KSh' },
  ZAR: { symbol: 'R' },
  GHS: { symbol: 'GH₵' },
  BRL: { symbol: 'R$' },
  MXN: { symbol: '$' },
  ARS: { symbol: '$' },
  CLP: { symbol: '$', exponent: 0 },
  COP: { symbol: '$', exponent: 0 },
};

const PRIORITY_CURRENCIES = ['USD', 'EUR', 'NPR', 'INR'] as const;

/** The currencies offered in Settings: USD, EUR, NPR, INR first, then the rest alphabetically. */
export const SUPPORTED_CURRENCIES: readonly string[] = [
  ...PRIORITY_CURRENCIES,
  ...Object.keys(TABLE)
    .filter((c) => !PRIORITY_CURRENCIES.includes(c as (typeof PRIORITY_CURRENCIES)[number]))
    .sort((a, b) => a.localeCompare(b)),
];

export function currencyInfo(code: string): CurrencyInfo {
  const upper = code.toUpperCase();
  const known = TABLE[upper];
  return {
    code: upper,
    symbol: known?.symbol ?? upper,
    exponent: known?.exponent ?? 2,
    grouping: known?.grouping ?? 'standard',
  };
}
