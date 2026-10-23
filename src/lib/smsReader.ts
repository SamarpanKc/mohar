import { NativeModules, Platform } from 'react-native';

export type SmsMessage = { id: string; sender: string; body: string; timestamp: number };
type SmsNative = { readPage: (start: number, end: number, afterId: string) => Promise<SmsMessage[]> };
// The bridge stays behind a platform boundary; Expo Go and iOS have no reader.
const native = NativeModules.TrackFlowSms as SmsNative | undefined;
export const smsReaderAvailable = Platform.OS === 'android' && native !== undefined;
export async function readSmsPage(start: number, end: number, afterId: string): Promise<SmsMessage[]> {
  if (!smsReaderAvailable || !native) throw new Error('reader_unavailable');
  return native.readPage(start, end, afterId);
}

