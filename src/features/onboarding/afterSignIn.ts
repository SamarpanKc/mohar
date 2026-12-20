import { router } from 'expo-router';

import { track } from '@/lib/analytics';
import { checkAlerts, checkSms, type Access } from '@/lib/captureAccess';
import { getSettings, updateSettings } from '@/lib/settings';
import { smsReaderAvailable } from '@/lib/smsReader';
import { refreshAccountProfile } from '@/sync/profile';

import { needsName, nextAfterSignIn } from './nextStep';

/** Opens the timeline and marks first run as done. */
export async function openTimeline(): Promise<void> {
  if (!getSettings().onboarded) {
    await updateSettings({ onboarded: true });
    track('onboarding_completed');
  }
  router.replace('/(tabs)');
}

/**
 * Runs after every successful sign-in (Google, email, restore): fills your
 * profile from the account, then checks capture. Asks for payment alerts only
 * when neither they nor SMS are on; SMS starts the 90-day import the first time.
 */
export async function continueAfterSignIn(): Promise<void> {
  // The 90-day import offer waits 12 hours from here.
  await updateSettings({ startedAt: Date.now() });
  await refreshAccountProfile();
  // Your name comes first, once; finishing it calls back here.
  if (needsName(getSettings())) {
    router.replace('/(onboarding)/name');
    return;
  }
  let sms: Access = 'denied';
  let alerts: Access = 'denied';
  try {
    [sms, alerts] = await Promise.all([checkSms(), checkAlerts()]);
  } catch {
    // Treated as not granted: the capture step explains and lets you retry.
  }
  const step = nextAfterSignIn(sms, alerts, smsReaderAvailable, getSettings().smsImportedAt);
  if (step === 'smsSetup') router.replace('/(onboarding)/setup');
  else if (step === 'import') router.replace('/(onboarding)/import');
  else await openTimeline();
}
