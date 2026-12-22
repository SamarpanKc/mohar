import { router } from 'expo-router';

import { SmsAccessPage } from '@/features/onboarding/SmsAccessPage';
import { t as strings } from '@/i18n/en';

/** The SMS page outside first run: from the timeline's nudge, and SMS and alerts in Settings. */
export default function SmsAccessScreen() {
  const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)'); };
  return <SmsAccessPage later={strings.smsAccess.later} onLeave={leave} />;
}
