import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';

import { offerSms } from '@/features/capture/smsNudge';
import { t as strings } from '@/i18n/en';
import { captureSupported, checkSms, type Access } from '@/lib/captureAccess';
import { updateSettings, useSettings } from '@/lib/settings';
import { Button, Icon, Text, useTheme } from '@/ui';

/**
 * The timeline's capture nudge: bank SMS is off. It opens the SMS page, which explains
 * before Android asks. "Not now" hides it for 30 days, so saying no is respected.
 * Never blocks the app; rechecks whenever the app comes back.
 */
export function CaptureOffBanner({ fallback = null, wantsSms = true }: {
  /** Shown instead when capture needs nothing (the screen's one nudge). */
  fallback?: ReactNode;
  /** False when you said you have no bank or wallet: nothing to read. */
  wantsSms?: boolean;
}) {
  const t = useTheme();
  const settings = useSettings();
  const [sms, setSms] = useState<Access | null>(null);

  useEffect(() => {
    if (!captureSupported) return;
    const refresh = () => { checkSms().then(setSms, () => setSms(null)); };
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, []);

  if (!wantsSms || !captureSupported || sms === null) return <>{fallback}</>;
  if (!offerSms({ sms, dismissedAt: settings.smsNudgeDismissedAt, now: Date.now() })) return <>{fallback}</>;
  const n = strings.smsNudge;
  return (
    <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.md, gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        <Icon name="MessageSquareText" color="brandText" />
        <Text variant="labelStrong" style={{ flex: 1 }}>{n.title}</Text>
      </View>
      <Text variant="bodyRead" color="inkMuted">{n.text}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        <Button label={n.open} icon="ArrowRight" iconEnd onPress={() => router.push('/sms-access')} />
        <Button variant="ghost" label={n.later} onPress={() => void updateSettings({ smsNudgeDismissedAt: Date.now() })} />
      </View>
    </View>
  );
}
