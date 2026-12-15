// What the phone says about where its owner lives. Read once at startup;
// Settings can override currency and calendar.
import { getCalendars, getLocales } from 'expo-localization';

export type DeviceLocale = {
  /** BCP 47, e.g. "en-NP", "ne-NP", "en-US". */
  languageTag: string;
  regionCode: string | null;
  currencyCode: string;
  decimalSeparator: string;
  groupSeparator: string;
  timeZone: string | null;
  uses24hourClock: boolean;
};

const FALLBACK: DeviceLocale = {
  languageTag: 'en-US',
  regionCode: null,
  currencyCode: 'USD',
  decimalSeparator: '.',
  groupSeparator: ',',
  timeZone: null,
  uses24hourClock: false,
};

const NEPAL_SEPARATORS = { decimalSeparator: '.', groupSeparator: ',' } as const;

/**
 * Number separators for the phone's country. Phones in Nepal often run English
 * (Europe) or OEM locales that report space/comma ("12 345,60"); Nepal expects
 * "12,345.60". Falls back to "," and "." when missing or identical.
 */
export function resolveSeparators(
  locale: Pick<DeviceLocale, 'timeZone' | 'regionCode'> & {
    decimalSeparator?: string | null;
    groupSeparator?: string | null;
  },
): { decimalSeparator: string; groupSeparator: string } {
  if (inNepal(locale)) return NEPAL_SEPARATORS;
  const decimal = locale.decimalSeparator?.trim() || FALLBACK.decimalSeparator;
  const group = locale.groupSeparator || FALLBACK.groupSeparator;
  if (decimal === group) return { decimalSeparator: FALLBACK.decimalSeparator, groupSeparator: FALLBACK.groupSeparator };
  return { decimalSeparator: decimal, groupSeparator: group };
}

let cached: DeviceLocale | null = null;

export function deviceLocale(): DeviceLocale {
  if (cached) return cached;
  try {
    const locale = getLocales()[0];
    const calendar = getCalendars()[0];
    const base = {
      languageTag: locale?.languageTag ?? FALLBACK.languageTag,
      regionCode: locale?.regionCode ?? null,
      currencyCode: locale?.currencyCode ?? FALLBACK.currencyCode,
      timeZone: calendar?.timeZone ?? null,
      uses24hourClock: calendar?.uses24hourClock ?? false,
    };
    const { decimalSeparator, groupSeparator } = resolveSeparators({
      ...base,
      decimalSeparator: locale?.decimalSeparator,
      groupSeparator: locale?.digitGroupingSeparator,
    });
    cached = { ...base, decimalSeparator, groupSeparator };
  } catch {
    cached = FALLBACK;
  }
  return cached;
}

/**
 * The phone is in Nepal: the time zone first, since many phones there run
 * English (US). Older Android/ICU builds still report the legacy "Asia/Katmandu".
 * No location permission.
 */
export function inNepal(locale: Pick<DeviceLocale, 'timeZone' | 'regionCode'> = deviceLocale()): boolean {
  return locale.timeZone === 'Asia/Kathmandu' || locale.timeZone === 'Asia/Katmandu' || locale.regionCode === 'NP';
}

/** The money of the country the phone is in. */
export function regionCurrency(
  locale: Pick<DeviceLocale, 'timeZone' | 'regionCode' | 'currencyCode'> = deviceLocale(),
): string {
  return inNepal(locale) ? 'NPR' : locale.currencyCode;
}
