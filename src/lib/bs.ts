// Bikram Sambat, the calendar most people in Nepal use day to day. Optional:
// on by default only when the phone's region is Nepal, switchable in Settings.
// Works on the phone's local calendar date.
import DateConverter from '@remotemerge/nepali-date-converter';

export const BS_MONTHS = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Asoj',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export type BsDate = { year: number; month: number; day: number };

const pad2 = (n: number) => String(n).padStart(2, '0');

export function toBS(date: Date): BsDate {
  const ad = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const bs = new DateConverter(ad).toBs();
  return { year: bs.year, month: bs.month, day: bs.date };
}

/** Local midnight on a BS date. */
export function bsToLocal(year: number, month: number, day: number): Date {
  const ad = new DateConverter(`${year}-${pad2(month)}-${pad2(day)}`).toAd();
  return new Date(ad.year, ad.month - 1, ad.date);
}

export function bsMonthName(month: number): string {
  return BS_MONTHS[(month - 1 + 12) % 12];
}

/** BS year/month shifted by whole months. */
export function addBsMonths(year: number, month: number, offset: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + offset;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
