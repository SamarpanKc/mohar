import { router } from 'expo-router';

import { checkSms, type Access } from '@/lib/captureAccess';
import { getSettings, updateSettings } from '@/lib/settings';
import { smsReaderAvailable } from '@/lib/smsReader';
import { refreshAccountProfile } from '@/sync/profile';

import { nextAfterSignIn } from './nextStep';

/** Opens the timeline and marks first run as done. */
export async function openTimeline(): Promise<void> {
  if (!getSettings().onboarded) await updateSettings({ onboarded: true });
  router.replace('/(tabs)');
}

/**
 * Runs after every successful sign-in (Google, email, restore): fills your
 * profile from the account, then checks SMS access. Asks only when it isn't
 * already granted, and starts the 90-day import the first time it is.
 */
export async function continueAfterSignIn(): Promise<void> {
  await refreshAccountProfile();
  // About you comes first, once; finishing it calls back here.
  if (!getSettings().aboutAnsweredAt) {
    router.replace('/(onboarding)/about');
    return;
  }
  let sms: Access = 'denied';
  try {
    sms = await checkSms();
  } catch {
    // Treated as not granted: the SMS step explains and lets you retry.
  }
  const step = nextAfterSignIn(sms, smsReaderAvailable, getSettings().smsImportedAt);
  if (step === 'smsSetup') router.replace({ pathname: '/(onboarding)/setup', params: { from: 'signin' } });
  else if (step === 'import') router.replace('/(onboarding)/import');
  else await openTimeline();
}
