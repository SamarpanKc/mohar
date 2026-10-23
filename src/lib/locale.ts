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

let cached: DeviceLocale | null = null;

export function deviceLocale(): DeviceLocale {
  if (cached) return cached;
  try {
    const locale = getLocales()[0];
    const calendar = getCalendars()[0];
    cached = {
      languageTag: locale?.languageTag ?? FALLBACK.languageTag,
      regionCode: locale?.regionCode ?? null,
      currencyCode: locale?.currencyCode ?? FALLBACK.currencyCode,
      decimalSeparator: locale?.decimalSeparator ?? FALLBACK.decimalSeparator,
      groupSeparator: locale?.digitGroupingSeparator ?? FALLBACK.groupSeparator,
      timeZone: calendar?.timeZone ?? null,
      uses24hourClock: calendar?.uses24hourClock ?? false,
    };
  } catch {
    cached = FALLBACK;
  }
  return cached;
}
