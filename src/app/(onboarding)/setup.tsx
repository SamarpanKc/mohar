import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { openTimeline } from '@/features/onboarding/afterSignIn';
import { afterAlertAccess } from '@/features/onboarding/nextStep';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { RevealText } from '@/features/onboarding/RevealText';
import { rise } from '@/features/onboarding/rise';
import { SmsAccessPage } from '@/features/onboarding/SmsAccessPage';
import { SampleAlert } from '@/features/onboarding/SampleAlert';
import { SAMPLE_MINOR, SampleCapture } from '@/features/onboarding/SampleCapture';
import { TrustLine } from '@/features/onboarding/TrustLine';
import { applyReminderSchedule } from '@/features/reminder/reminder';
import { t as strings } from '@/i18n/en';
import { callNameOf } from '@/lib/callName';
import { captureSupported, checkAlerts, checkNotifications, openAlertSettings, openAppSettings, requestNotifications } from '@/lib/captureAccess';
import { holdHaptic, tickHaptic } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { updateSettings, useSettings } from '@/lib/settings';
import { Button, Text, useTheme } from '@/ui';

const s = strings.onboarding.alerts;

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
  return askSms ? <SmsAccessPage step={3} later={strings.smsAccess.skip} onLeave={withoutSms} /> : <AlertsStep />;
}

/**
 * Wallet and bank app alerts (Android's notification access), explained before the
 * switch. Once it is on, Mohar asks to send its own notifications, on Android 13
 * and later only: older phones allow those already, so they go straight in.
 */
function AlertsStep() {
  const t = useTheme();
  const animate = !useReducedMotion();
  const call = callNameOf(useSettings());
  const [phase, setPhase] = useState<'access' | 'nudge'>('access');
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  /** Android's settings were opened from here, so coming back without access needs a hint. */
  const opened = useRef(false);
  const leaving = useRef(false);

  const enterApp = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    try { await openTimeline(); } catch { leaving.current = false; setError(true); }
  }, []);

  useEffect(() => {
    const refresh = async () => {
      const next = afterAlertAccess(await checkAlerts(), await checkNotifications());
      if (next === 'stay') { setMissed(opened.current); return; }
      if (opened.current) { opened.current = false; holdHaptic(); }
      if (next === 'nudge') setPhase('nudge');
      else await enterApp();
    };
    void refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => sub.remove();
  }, [enterApp]);

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(false);
    try { await work(); } catch { setError(true); } finally { setBusy(false); }
  };
  const turnOn = () => run(async () => { opened.current = true; await openAlertSettings(); });
  const nudge = () => run(async () => {
    // Yes or no, the next page is the app: one ask is enough.
    if (await requestNotifications() === 'granted') {
      tickHaptic();
      await updateSettings({ reminderOn: true });
      applyReminderSchedule();
    }
    await enterApp();
  });

  const enter = (delay: number) => (animate ? rise(delay) : undefined);
  const failed = error ? <Text variant="bodyRead" color="hueCoral" accessibilityLiveRegion="polite">{strings.onboarding.failed}</Text> : null;

  if (phase === 'nudge') {
    return (
      <OnboardingPage key="nudge" step={3} footer={(
        <Animated.View entering={enter(900)} style={{ gap: t.spacing.sm }}>
          {failed}
          <Button variant="light" size="lg" fullWidth icon="Bell" disabled={busy} label={s.nudgeYes} onPress={() => void nudge()} />
          <Button variant="ghostLight" fullWidth disabled={busy} label={s.nudgeNo} onPress={() => void enterApp()} />
        </Animated.View>
      )}>
        <RevealText words={s.nudgeTitle(call)} variant="titleScreen" delay={100} />
        <Animated.View entering={enter(500)} style={{ gap: t.spacing.lg }}>
          <Text variant="bodyLg" color="mist">{s.nudgeText}</Text>
          <SampleAlert when={strings.time.justNow} title={strings.captureLive.paidFrom(formatMoney(SAMPLE_MINOR), strings.onboarding.sample.sender)}
            text={strings.captureLive.tap} />
          <Text variant="bodyRead" color="mist">{s.nudgeOff}</Text>
        </Animated.View>
      </OnboardingPage>
    );
  }

  return (
    <OnboardingPage key="access" step={3} footer={(
      <Animated.View entering={enter(900)} style={{ gap: t.spacing.sm }}>
        {failed}
        {missed ? (
          <View accessibilityLiveRegion="polite" style={{ gap: t.spacing.sm }}>
            <Text variant="bodyRead" color="spark">{s.missed}</Text>
            <Button variant="glass" fullWidth disabled={busy} label={s.appInfo} onPress={() => void run(openAppSettings)} />
          </View>
        ) : <Text variant="meta" color="mist">{s.warning}</Text>}
        <Button variant="light" size="lg" fullWidth icon="ArrowRight" iconEnd disabled={busy} label={s.turnOn} onPress={() => void turnOn()} />
        <Button variant="ghostLight" fullWidth disabled={busy} label={s.byHand} onPress={() => void enterApp()} />
      </Animated.View>
    )}>
      {/* The hint and its button take the picture's place, so the main action stays in view. */}
      {missed ? null : <SampleCapture icon="Bell" animate={animate} />}
      <RevealText words={s.title(call)} variant="titleScreen" delay={400} />
      <Animated.View entering={enter(750)} style={{ gap: t.spacing.sm }}>
        <TrustLine icon="Bell" text={s.reads} />
        <TrustLine icon="X" text={s.skips} />
        <TrustLine icon="ShieldCheck" text={s.privacy} />
      </Animated.View>
    </OnboardingPage>
  );
}
