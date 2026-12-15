import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';

import { offerHistoryImport } from '@/features/capture/importNudge';
import { t as strings } from '@/i18n/en';
import { captureSupported, checkAlerts, checkSms, openAppSettings, requestSms, type Access } from '@/lib/captureAccess';
import { updateSettings, useSettings } from '@/lib/settings';
import { Button, Icon, Nudge, Text, useTheme } from '@/ui';

/**
 * The timeline's capture nudge. Never blocks the app; rechecks whenever the app comes back.
 * - Neither payment alerts nor bank SMS on: tapping opens SMS and alerts settings.
 * - Capturing, but the last 90 days never imported, after 10 payments and 12 hours from
 *   sign-in or setup: offers the import, which asks for SMS access once. "Not now" hides it for 30 days.
 */
export function CaptureOffBanner({ fallback = null, wantsSms = true, payments }: {
  /** Shown instead when capture needs nothing (the screen's one nudge). */
  fallback?: ReactNode;
  /** False when you said you have no bank or wallet: nothing to read. */
  wantsSms?: boolean;
  /** Payments in Mohar so far. */
  payments: number;
}) {
  const t = useTheme();
  const settings = useSettings();
  const [sms, setSms] = useState<Access | null>(null);
  const [alerts, setAlerts] = useState<Access | null>(null);

  useEffect(() => {
    if (!captureSupported) return;
    const refresh = () => {
      checkSms().then(setSms, () => setSms(null));
      checkAlerts().then(setAlerts, () => setAlerts(null));
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, []);

  // Set up without signing in, or before this existed: the 12 hours start now.
  useEffect(() => {
    if (!settings.startedAt) void updateSettings({ startedAt: Date.now() });
  }, [settings.startedAt]);

  if (!wantsSms || !captureSupported || sms === null || alerts === null) return <>{fallback}</>;
  if (sms !== 'granted' && alerts !== 'granted') {
    return (
      <Nudge
        tone="attention"
        icon="Bell"
        title={strings.captureOff.title}
        text={strings.captureOff.text}
        onPress={() => router.push('/capture')}
      />
    );
  }
  if (!offerHistoryImport({ sms, smsImportedAt: settings.smsImportedAt, payments, startedAt: settings.startedAt, dismissedAt: settings.importNudgeDismissedAt, now: Date.now() })) {
    return <>{fallback}</>;
  }
  const n = strings.importNudge;
  const importHistory = async () => {
    const access = await requestSms();
    setSms(access);
    if (access === 'granted') router.push('/(onboarding)/import');
    else if (access === 'blocked') await openAppSettings();
  };
  return (
    <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.md, gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        <Icon name="Download" color="brandText" />
        <Text variant="labelStrong" style={{ flex: 1 }}>{n.title(payments)}</Text>
      </View>
      <Text variant="bodyRead" color="inkMuted">{n.text}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        <Button label={n.import} icon="Download" onPress={() => void importHistory()} />
        <Button variant="ghost" label={n.later} onPress={() => void updateSettings({ importNudgeDismissedAt: Date.now() })} />
      </View>
    </View>
  );
}
