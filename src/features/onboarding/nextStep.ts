// Where a sign-in lands. Pure so tests run it directly.
import type { Access } from '@/lib/captureAccess';

export type AfterSignIn = 'timeline' | 'smsSetup' | 'import';
export type WithoutAccount = 'name' | 'alerts' | 'timeline';

/** The name step is asked once, on first run only. */
export function needsName(s: { onboarded: boolean; aboutAnsweredAt: string }): boolean {
  return !s.onboarded && !s.aboutAnsweredAt;
}

/** "Continue without an account": the next first-run step, or back to the timeline once set up. */
export function withoutAccount(s: { onboarded: boolean; aboutAnsweredAt: string }): WithoutAccount {
  if (s.onboarded) return 'timeline';
  return needsName(s) ? 'name' : 'alerts';
}

/**
 * The payment alerts step, rechecked whenever the app comes back:
 * - off: stay, with the explanation.
 * - on, but Mohar may not send its own notifications (Android 13 and later): ask once.
 * - on and allowed (always so before Android 13), or nothing to turn on here: the app.
 */
export function afterAlertAccess(alerts: Access, notifications: Access): 'stay' | 'nudge' | 'app' {
  if (alerts === 'unsupported') return 'app';
  if (alerts !== 'granted') return 'stay';
  return notifications === 'granted' || notifications === 'unsupported' ? 'app' : 'nudge';
}

/**
 * - SMS not readable on this platform or build: straight to the timeline.
 * - SMS allowed but the 90-day import never finished on this phone: the import.
 * - SMS or payment alerts on: the timeline, with no prompt.
 * - Neither: the capture step (payment alerts first), on every sign-in until one is.
 */
export function nextAfterSignIn(sms: Access, alerts: Access, readerAvailable: boolean, smsImportedAt: string): AfterSignIn {
  if (sms === 'unsupported') return 'timeline';
  if (sms === 'granted' && readerAvailable && !smsImportedAt) return 'import';
  if (sms === 'granted' || alerts === 'granted') return 'timeline';
  return 'smsSetup';
}

export type AfterSmsAnswer = 'import' | 'timeline' | 'stay';

/**
 * "Allow SMS access" on the disclosure page, after Android answers:
 * - allowed and this build can read SMS: the 90-day import (banks found), then balances.
 * - allowed but no reader (Expo Go), or no SMS on this platform: the timeline.
 * - said no or blocked: stay on the page, which says payments still work without it.
 */
export function afterSmsAnswer(sms: Access, readerAvailable: boolean): AfterSmsAnswer {
  if (sms === 'granted') return readerAvailable ? 'import' : 'timeline';
  if (sms === 'unsupported') return 'timeline';
  return 'stay';
}
