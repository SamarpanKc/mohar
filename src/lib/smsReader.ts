import { NativeModules, Platform } from 'react-native';

export type SmsMessage = { id: string; sender: string; body: string; timestamp: number };
type SmsNative = {
  readPage: (start: number, end: number, afterId: string) => Promise<SmsMessage[]>;
  /** Builds without the new-SMS receiver (before a rebuild) don't have this. */
  notifyPayment?: (title: string, text: string, url: string) => void;
  // Evening reminder (plugins/sms/MoharReminder.kt); missing before a rebuild.
  setReminder?: (enabled: boolean, hour: number, minute: number) => void;
  saveReminderDraft?: (date: string, title: string, text: string, fallbackTitle: string, fallbackText: string) => void;
  markOpened?: (at: number) => void;
  reminderShownAt?: () => Promise<number>;
};
// The bridge stays behind a platform boundary; Expo Go and iOS have no reader.
const native = NativeModules.MoharSms as SmsNative | undefined;
export const smsReaderAvailable = Platform.OS === 'android' && native !== undefined;
export async function readSmsPage(start: number, end: number, afterId: string): Promise<SmsMessage[]> {
  if (!smsReaderAvailable || !native) throw new Error('reader_unavailable');
  return native.readPage(start, end, afterId);
}

/** A local Android notification; tapping it opens `url` in Mohar. Silent no-op elsewhere. */
export function notifyPayment(title: string, text: string, url: string): void {
  if (smsReaderAvailable) native?.notifyPayment?.(title, text, url);
}

/** Turn the daily evening alarm on or off at hour:minute. No-op where there is no native module. */
export function setReminderSchedule(enabled: boolean, hour: number, minute: number): void {
  if (smsReaderAvailable) native?.setReminder?.(enabled, hour, minute);
}

/** Tonight's line (built from parsed totals only), shown by the alarm without starting the app. */
export function saveReminderDraft(date: string, title: string, text: string, fallbackTitle: string, fallbackText: string): void {
  if (smsReaderAvailable) native?.saveReminderDraft?.(date, title, text, fallbackTitle, fallbackText);
}

export function markAppOpened(at: number): void {
  if (smsReaderAvailable) native?.markOpened?.(at);
}

/** When tonight's reminder last showed (ms), for the bell's dot; 0 if never or unknown. */
export async function reminderShownAt(): Promise<number> {
  if (!smsReaderAvailable || !native?.reminderShownAt) return 0;
  try { return await native.reminderShownAt(); } catch { return 0; }
}
