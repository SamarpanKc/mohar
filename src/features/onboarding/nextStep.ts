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
 * - SMS not allowed: the SMS step, on every sign-in until it is.
 * - Allowed but the 90-day import never finished on this phone: the import.
 * - Otherwise: the timeline, with no prompt.
 */
export function nextAfterSignIn(sms: Access, readerAvailable: boolean, smsImportedAt: string): AfterSignIn {
  if (sms === 'unsupported') return 'timeline';
  if (sms !== 'granted') return 'smsSetup';
  if (!readerAvailable) return 'timeline';
  return smsImportedAt ? 'timeline' : 'import';
}
