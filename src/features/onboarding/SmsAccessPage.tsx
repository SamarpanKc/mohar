import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { afterSmsAnswer } from '@/features/onboarding/nextStep';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { RevealText } from '@/features/onboarding/RevealText';
import { rise } from '@/features/onboarding/rise';
import { SampleCapture } from '@/features/onboarding/SampleCapture';
import { TrustLine } from '@/features/onboarding/TrustLine';
import { t as strings } from '@/i18n/en';
import { checkSms, openAppSettings, requestSms, type Access } from '@/lib/captureAccess';
import { tickHaptic } from '@/lib/haptics';
import { smsReaderAvailable } from '@/lib/smsReader';
import { Button, Text, useTheme } from '@/ui';

const s = strings.smsAccess;

/**
 * Google Play's prominent disclosure: what Mohar reads from SMS, why, and where it
 * goes, on its own page before Android's SMS prompt. Every path to the prompt comes
 * through here: first run (setup.tsx), the timeline's nudge, SMS and alerts in Settings.
 * Saying no is always a button, and Mohar goes on without SMS.
 */
export function SmsAccessPage({ step, later, onLeave }: {
  /** First run only: where you are. */
  step?: number;
  /** The button that goes on without SMS. */
  later: string;
  onLeave: () => void;
}) {
  const t = useTheme();
  const animate = !useReducedMotion();
  const [sms, setSms] = useState<Access | null>(null);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);

  // Coming back from Android settings, show what was allowed there.
  useEffect(() => {
    const refresh = () => {
      // Android only reports "not allowed"; that it is blocked comes from asking, so keep it.
      checkSms().then((now) => setSms((was) => (was === 'blocked' && now === 'denied' ? was : now)), () => setSms('denied'));
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, []);

  const allow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (sms === 'blocked') { await openAppSettings(); return; }
      const answer = sms === 'granted' ? sms : await requestSms();
      setSms(answer); setAsked(true);
      const next = afterSmsAnswer(answer, smsReaderAvailable);
      if (next === 'import') { tickHaptic(); router.replace('/(onboarding)/import'); }
      else if (next === 'timeline') onLeave();
    } finally {
      setBusy(false);
    }
  };

  const enter = (delay: number) => (animate ? rise(delay) : undefined);
  const off = asked && (sms === 'denied' || sms === 'blocked');
  return (
    <OnboardingPage step={step} footer={(
      <View style={{ gap: t.spacing.sm }}>
        {off ? (
          <Text variant="bodyRead" color="spark" accessibilityLiveRegion="polite">{sms === 'blocked' ? s.blocked : s.denied}</Text>
        ) : null}
        <Button variant="light" size="lg" fullWidth icon="ArrowRight" iconEnd disabled={busy || sms === null}
          label={sms === 'granted' ? s.import : sms === 'blocked' ? s.openSettings : s.allow} onPress={() => void allow()} />
        <Button variant="ghostLight" fullWidth disabled={busy} label={later} onPress={onLeave} />
      </View>
    )}>
      <SampleCapture icon="MessageSquareText" animate={animate} />
      <RevealText words={s.title} variant="titleScreen" delay={350} animate={animate} />
      <Animated.View entering={enter(650)} style={{ gap: t.spacing.md }}>
        <Text variant="bodyLg" color="mist">{s.text}</Text>
        <TrustLine icon="X" text={s.skips} />
        <TrustLine icon="ShieldCheck" text={s.privacy} />
      </Animated.View>
    </OnboardingPage>
  );
}
