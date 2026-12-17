// Where a sign-in lands. Pure so tests run it directly.
import type { Access } from '@/lib/captureAccess';

export type AfterSignIn = 'timeline' | 'smsSetup' | 'import';
export type WithoutAccount = 'about' | 'aboutExisting' | 'smsSetup' | 'timeline';

/**
 * "Continue without an account": About you first (once). Someone already set up
 * answers it as `existing`, so finishing returns to the timeline, not SMS setup.
 */
export function withoutAccount(s: { onboarded: boolean; aboutAnsweredAt: string }): WithoutAccount {
  if (!s.aboutAnsweredAt) return s.onboarded ? 'aboutExisting' : 'about';
  return s.onboarded ? 'timeline' : 'smsSetup';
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
 * The intro's "Allow SMS access", after Android answers:
 * - allowed and this build can read SMS: the 90-day import (banks found), then balances.
 * - allowed but no reader (Expo Go), or no SMS on this platform: the timeline.
 * - said no or blocked: stay on the intro, which offers adding payments by hand.
 */
export function afterSmsAnswer(sms: Access, readerAvailable: boolean): AfterSmsAnswer {
  if (sms === 'granted') return readerAvailable ? 'import' : 'timeline';
  if (sms === 'unsupported') return 'timeline';
  return 'stay';
}
