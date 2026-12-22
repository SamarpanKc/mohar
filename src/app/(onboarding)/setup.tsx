import { useState } from 'react';

import { openTimeline } from '@/features/onboarding/afterSignIn';
import { AlertsAccessPage } from '@/features/onboarding/AlertsAccessPage';
import { SmsAccessPage } from '@/features/onboarding/SmsAccessPage';
import { t as strings } from '@/i18n/en';
import { captureSupported } from '@/lib/captureAccess';
import { updateSettings } from '@/lib/settings';

/**
 * First run, step 3: bank SMS, the main way payments fill in, explained before Android
 * asks. Saying yes goes to the 90-day import. Going on without SMS offers wallet and bank
 * app alerts instead, and from there, adding payments by hand.
 */
export default function SetupScreen() {
  // Off Android there is no SMS to read; the alerts step moves on by itself.
  const [askSms, setAskSms] = useState(captureSupported);
  const withoutSms = () => {
    // The timeline doesn't ask again for 30 days.
    void updateSettings({ smsNudgeDismissedAt: Date.now() });
    setAskSms(false);
  };
  return askSms ? <SmsAccessPage step={3} later={strings.smsAccess.skip} onLeave={withoutSms} /> : <AlertsAccessPage step={3} later={strings.onboarding.alerts.byHand} onDone={openTimeline} />;
}

