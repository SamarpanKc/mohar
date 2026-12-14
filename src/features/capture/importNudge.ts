// When the timeline offers to import the last 90 days of bank SMS. Pure, so tests run it directly.
import type { Access } from '@/lib/captureAccess';

/** Payments seen before the offer: enough that Mohar has earned some trust. */
export const IMPORT_NUDGE_AFTER = 10;
const SNOOZE_MS = 30 * 86_400_000;

/**
 * Offered once SMS isn't allowed and the import never ran, after 10 payments,
 * and again 30 days after "Not now". With SMS allowed, the next open imports by itself.
 */
export function offerHistoryImport(s: {
  sms: Access;
  smsImportedAt: string;
  payments: number;
  dismissedAt: number;
  now: number;
}): boolean {
  if (s.sms === 'granted' || s.sms === 'unsupported' || s.smsImportedAt) return false;
  if (s.payments < IMPORT_NUDGE_AFTER) return false;
  return s.now - s.dismissedAt >= SNOOZE_MS;
}
