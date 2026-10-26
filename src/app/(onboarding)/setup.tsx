import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { t as strings } from '@/i18n/en';
import { captureSupported, checkSms, checkNotifications, requestSms, requestNotifications, openAppSettings, type Access } from '@/lib/captureAccess';
import { getSettings, updateSettings } from '@/lib/settings';
import { Button, Icon, Text, useTheme } from '@/ui';

export default function SetupScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // After a sign-in this screen asks for SMS only, and moves on by itself once it is allowed.
  const fromSignIn = useLocalSearchParams<{ from?: string }>().from === 'signin';
  const movedOn = useRef(false);
  const [sms, setSms] = useState<Access>('denied');
  const [notifications, setNotifications] = useState<Access>('denied');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const refresh = async () => {
      try { setSms(await checkSms()); setNotifications(await checkNotifications()); }
      catch { setError(true); }
    };
    void refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => sub.remove();
  }, []);
  // Granted here or in Android settings (the screen refreshes on return): continue to the import.
  useEffect(() => {
    if (!fromSignIn || sms !== 'granted' || movedOn.current) return;
    movedOn.current = true;
    void continueAfterSignIn();
  }, [fromSignIn, sms]);
  const ask = async (kind: 'sms' | 'notifications') => {
    if (busy) return;
    setBusy(true); setError(false);
    try {
      const current = kind === 'sms' ? sms : notifications;
      if (current === 'blocked') await openAppSettings();
      else if (kind === 'sms') setSms(await requestSms());
      else setNotifications(await requestNotifications());
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  const skip = async () => {
    try { await updateSettings({ onboarded: true }); router.replace('/(tabs)'); }
    catch { setError(true); }
  };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.colors.surface }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl,
        paddingTop: insets.top + t.spacing.xl, paddingBottom: insets.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      {!getSettings().onboarded ? <OnboardingProgress step={3} /> : null}
      <Text variant="titleScreen">{fromSignIn ? strings.onboarding.setup.signInTitle : strings.onboarding.setup.title}</Text>
      <Text variant="bodyRead" color="inkMuted">
        {sms === 'blocked' ? strings.onboarding.setup.blockedText : fromSignIn ? strings.onboarding.setup.signInText : strings.captureImport.setupText}
      </Text>
      <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.lg, gap: t.spacing.md }}>
        <Icon name="MessageSquareText" color="brandText" />
        <Text variant="titleSection">{captureSupported ? strings.onboarding.setup.smsTitle : strings.onboarding.setup.iosSmsTitle}</Text>
        <Text variant="bodyRead" color="inkMuted">{captureSupported ? strings.captureImport.scope : strings.captureImport.unavailable}</Text>
        {captureSupported ? <Button variant={fromSignIn ? 'primary' : 'secondary'} size={fromSignIn ? 'lg' : 'md'} fullWidth disabled={busy || sms === 'granted'}
          label={sms === 'granted' ? strings.onboarding.setup.smsDone : sms === 'blocked' ? strings.onboarding.setup.openSettings : strings.onboarding.setup.allow}
          onPress={() => void ask('sms')} /> : null}
      </View>
      {captureSupported && !fromSignIn ? <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.lg, gap: t.spacing.md }}>
        <Icon name="Bell" color="brandText" />
        <Text variant="titleSection">{strings.onboarding.setup.notifTitle}</Text>
        <Text variant="bodyRead" color="inkMuted">{strings.captureImport.notificationNote}</Text>
        <Button variant="secondary" fullWidth disabled={busy || notifications === 'granted'}
          label={notifications === 'granted' ? strings.onboarding.setup.notifDone : notifications === 'blocked' ? strings.onboarding.setup.openSettings : strings.onboarding.setup.allow}
          onPress={() => void ask('notifications')} />
      </View> : null}
      <Text variant="meta" color="inkMuted">{strings.captureImport.privacy}</Text>
      {error ? <Text variant="bodyRead" color="danger" accessibilityLiveRegion="polite">{strings.captureImport.failed}</Text> : null}
      {captureSupported && !fromSignIn ? <Button size="lg" fullWidth disabled={busy || sms !== 'granted'}
        label={strings.onboarding.setup.import} onPress={() => router.push('/(onboarding)/import')} /> : null}
      <Button variant="ghost" fullWidth disabled={busy}
        label={fromSignIn ? strings.onboarding.setup.withoutSms : strings.onboarding.setup.skip} onPress={() => void skip()} />
    </ScrollView>
  );
}

