import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { t as strings } from '@/i18n/en';
import { captureSupported, checkSms, type Access } from '@/lib/captureAccess';
import { Nudge } from '@/ui';

/**
 * Shown on the timeline when bank SMS reading has been turned off (or never
 * allowed). Never blocks the app; tapping opens the SMS step, which moves on
 * by itself once access is allowed. Rechecks whenever the app comes back.
 */
export function CaptureOffBanner() {
  const [sms, setSms] = useState<Access | null>(null);

  useEffect(() => {
    if (!captureSupported) return;
    const refresh = () => {
      checkSms().then(setSms, () => setSms(null));
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, []);

  if (!captureSupported || sms === null || sms === 'granted' || sms === 'unsupported') return null;
  return (
    <Nudge
      tone="attention"
      icon="MessageSquareText"
      title={strings.captureOff.title}
      text={strings.captureOff.text}
      onPress={() => router.push({ pathname: '/(onboarding)/setup', params: { from: 'signin' } })}
    />
  );
}
