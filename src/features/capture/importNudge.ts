// When the timeline offers to import the last 90 days of bank SMS. Pure, so tests run it directly.
import type { Access } from '@/lib/captureAccess';

/** Payments seen before the offer: enough that Mohar has earned some trust. */
export const IMPORT_NUDGE_AFTER = 10;
/** Hours after signing in (or finishing setup) before the offer, so it never greets you. */
export const IMPORT_NUDGE_WAIT_HOURS = 12;
const WAIT_MS = IMPORT_NUDGE_WAIT_HOURS * 3_600_000;
const SNOOZE_MS = 30 * 86_400_000;

/**
 * Offered once SMS isn't allowed and the import never ran, after 10 payments and
 * 12 hours after signing in or finishing setup, and again 30 days after "Not now". With SMS allowed, the next open imports by itself.
 */
export function offerHistoryImport(s: {
  sms: Access;
  smsImportedAt: string;
  payments: number;
  /** When this phone last signed in or finished setup (ms); 0 is not known yet. */
  startedAt: number;
  dismissedAt: number;
  now: number;
}): boolean {
  if (s.sms === 'granted' || s.sms === 'unsupported' || s.smsImportedAt) return false;
  if (s.payments < IMPORT_NUDGE_AFTER) return false;
  if (!s.startedAt || s.now - s.startedAt < WAIT_MS) return false;
  return s.now - s.dismissedAt >= SNOOZE_MS;
}
