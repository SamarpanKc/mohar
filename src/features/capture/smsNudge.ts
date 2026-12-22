// When the timeline offers to turn on bank SMS. Pure, so tests run it directly.
import type { Access } from '@/lib/captureAccess';

const SNOOZE_MS = 30 * 86_400_000;

/**
 * While SMS isn't allowed, and again 30 days after saying no ("Not now" here, or
 * "Continue without SMS" in first run). With SMS allowed, the next open imports by itself.
 */
export function offerSms(s: { sms: Access; dismissedAt: number; now: number }): boolean {
  if (s.sms === 'granted' || s.sms === 'unsupported') return false;
  return s.now - s.dismissedAt >= SNOOZE_MS;
}
