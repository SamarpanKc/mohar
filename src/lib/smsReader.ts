import { NativeModules, Platform } from 'react-native';

export type SmsMessage = { id: string; sender: string; body: string; timestamp: number };
type SmsNative = {
  readPage: (start: number, end: number, afterId: string) => Promise<SmsMessage[]>;
  /** Builds without the new-SMS receiver (before a rebuild) don't have this. */
  notifyPayment?: (title: string, text: string, url: string) => void;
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
