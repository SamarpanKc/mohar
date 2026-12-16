import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { t as strings } from '@/i18n/en';
import {
  captureSupported, checkAlerts, checkNotifications, openAlertSettings, openAppSettings, requestNotifications, type Access,
} from '@/lib/captureAccess';
import { getSettings, updateSettings } from '@/lib/settings';
import { applyReminderSchedule } from '@/features/reminder/reminder';
import { Button, Icon, Text, useTheme } from '@/ui';

/**
 * Capture setup: payment alerts first (notification access, no SMS permission),
 * then Mohar's own notifications. Bank SMS history is offered later, from the
 * timeline once payments have come in, or in Settings.
 */
export default function SetupScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // After a sign-in this screen asks for payment alerts only, and moves on by itself once they are on.
  const fromSignIn = useLocalSearchParams<{ from?: string }>().from === 'signin';
  const movedOn = useRef(false);
  const [alerts, setAlerts] = useState<Access>('denied');
  const [notifications, setNotifications] = useState<Access>('denied');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const s = strings.onboarding.setup;
  useEffect(() => {
    const refresh = async () => {
      try { setAlerts(await checkAlerts()); setNotifications(await checkNotifications()); }
      catch { setError(true); }
    };
    void refresh();
    // Notification access is switched on in Android settings; back here, show it.
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!fromSignIn || alerts !== 'granted' || movedOn.current) return;
    movedOn.current = true;
    void continueAfterSignIn();
  }, [fromSignIn, alerts]);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(false);
    try { await work(); } catch { setError(true); } finally { setBusy(false); }
  };
  const askNotifications = () => run(async () => {
    if (notifications === 'blocked') await openAppSettings();
    else {
      const next = await requestNotifications();
      setNotifications(next);
      // Allowed here means the evening reminder is wanted too.
      if (next === 'granted') { await updateSettings({ reminderOn: true }); applyReminderSchedule(); }
    }
  });
  const finish = () => run(async () => {
    if (fromSignIn) { await continueAfterSignIn(); return; }
    await updateSettings({ onboarded: true });
    router.replace('/(tabs)');
  });
  const on = alerts === 'granted';
  const card = { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.lg, gap: t.spacing.md };
  return (
    // The status bar inset sits outside the scroll, so content never slides under the clock.
    <View style={{ flex: 1, backgroundColor: t.colors.surface, paddingTop: insets.top }}>
    <ScrollView style={{ flex: 1, backgroundColor: t.colors.surface }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl,
        paddingTop: t.spacing.xl, paddingBottom: insets.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      {!getSettings().onboarded ? <OnboardingProgress step={3} /> : null}
      <Text variant="titleScreen">{fromSignIn ? s.signInAlertsTitle : s.title}</Text>
      <Text variant="bodyRead" color="inkMuted">{fromSignIn ? s.signInAlertsText : strings.captureImport.setupText}</Text>
      <View style={card}>
        <Icon name="Activity" color="brandText" />
        <Text variant="titleSection">{captureSupported ? s.alertsTitle : s.iosSmsTitle}</Text>
        <Text variant="bodyRead" color="inkMuted">{captureSupported ? s.alertsText : s.iosSmsText}</Text>
        {captureSupported && alerts !== 'unsupported' ? <>
          <Button variant={on ? 'secondary' : 'primary'} size="lg" fullWidth disabled={busy || on}
            label={on ? s.alertsDone : s.turnOn} onPress={() => void run(openAlertSettings)} />
          <View style={{ flexDirection: 'row', gap: t.spacing.xs }}>
            <Icon name={on ? 'Check' : 'Clock'} size={18} color={on ? 'moneyIn' : 'brandText'} />
            <Text variant="meta" color={on ? 'moneyIn' : 'inkMuted'} style={{ flex: 1 }} accessibilityLiveRegion="polite">
              {on ? s.trackingOn : s.trackingSoon}
            </Text>
          </View>
          {!on ? <>
            <Text variant="meta" color="inkMuted">{s.alertsHint}</Text>
            <Button variant="ghost" fullWidth label={s.appInfo} onPress={() => void run(openAppSettings)} />
          </> : null}
        </> : null}
      </View>
      {captureSupported && !fromSignIn ? <View style={card}>
        <Icon name="Bell" color="brandText" />
        <Text variant="titleSection">{s.remindTitle}</Text>
        <Text variant="bodyRead" color="inkMuted">{s.remindText}</Text>
        <Button variant="secondary" fullWidth disabled={busy || notifications === 'granted'}
          label={notifications === 'granted' ? s.notifDone : notifications === 'blocked' ? s.openSettings : s.allow}
          onPress={() => void askNotifications()} />
      </View> : null}
      <Text variant="meta" color="inkMuted">{s.privacy}</Text>
      {error ? <Text variant="bodyRead" color="danger" accessibilityLiveRegion="polite">{strings.captureImport.failed}</Text> : null}
      <Button size="lg" variant={on ? 'primary' : 'ghost'} fullWidth disabled={busy}
        label={on ? s.continue : s.skip} onPress={() => void finish()} />
    </ScrollView>
    </View>
  );
}
