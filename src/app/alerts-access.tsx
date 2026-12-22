import { router } from 'expo-router';

import { AlertsAccessPage } from '@/features/onboarding/AlertsAccessPage';
import { t as strings } from '@/i18n/en';

const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)'); };

/** The app alerts page outside first run, from SMS and alerts in Settings. */
export default function AlertsAccessScreen() {
  return <AlertsAccessPage later={strings.smsAccess.later} onDone={leave} />;
}
