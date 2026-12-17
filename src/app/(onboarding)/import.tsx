import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reconcileTransfers } from '@/features/capture/transfers';
import { startImport, useImport } from '@/features/onboarding/importer';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { exclusive } from '@/features/onboarding/scan';
import { t as strings } from '@/i18n/en';
import { checkNotifications, requestNotifications, type Access } from '@/lib/captureAccess';
import { getSettings, updateSettings, useSettings } from '@/lib/settings';
import { Button, Icon, Text, useTheme } from '@/ui';

export default function ImportScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const state = useImport();
  const { currency } = useSettings();
  const [saveError, setSaveError] = useState(false);
  const [alerts, setAlerts] = useState<Access | null>(null);
  useEffect(() => { startImport(); }, []);
  useEffect(() => { checkNotifications().then(setAlerts, () => setAlerts(null)); }, []);
  const finish = async () => {
    // Onboarded now, so a restart skips ahead; the balance check comes next.
    try { await updateSettings({ onboarded: true }); router.replace('/(onboarding)/balances'); }
    catch { setSaveError(true); }
  };
  const askAlerts = async () => {
    try { setAlerts(await requestNotifications()); } catch { setAlerts(null); }
  };
  const done = state.status === 'done';
  // Own-account moves in the 90 days become transfers before the balance check shows totals.
  useEffect(() => { if (done) void exclusive(reconcileTransfers).catch(() => null); }, [done]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.colors.surface }}
      contentContainerStyle={{ flexGrow: 1, padding: t.spacing.xl, paddingTop: inset.top + t.spacing.xl,
        paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      {!getSettings().onboarded ? <OnboardingProgress step={2} /> : null}
      <Icon name="MessageSquareText" color="brandText" />
      <Text variant="titleScreen">{done ? strings.captureImport.done : strings.onboarding.import.title(state.daysTotal)}</Text>
      <Text variant="bodyRead" color="inkMuted">{strings.captureImport.scope}</Text>
      <Text variant="amountHero">{Math.round(state.daysDone / state.daysTotal * 100)}%</Text>
      <Text variant="bodyRead" accessibilityLiveRegion="polite">{strings.onboarding.import.daysOf(state.daysDone, state.daysTotal)}</Text>
      <Text variant="meta" color="inkMuted">{strings.captureImport.stats(state.scanned, state.skipped, state.duplicates)}</Text>
      {state.error ? <Text variant="bodyRead" color="danger">{strings.captureImport[state.error]}</Text> : null}
      {state.otherCurrency > 0 ? <Text variant="bodyRead" color="attention">{strings.captureImport.otherCurrency(state.otherCurrency, currency)}</Text> : null}
      {state.sources.length === 0 ? <Text variant="bodyRead" color="inkMuted">
        {done ? strings.captureImport.empty : state.status === 'running' ? strings.captureImport.scanning : strings.captureImport.review}
      </Text> : state.sources.map(source => (
        <View key={source.id} style={{ backgroundColor: t.colors.surfaceRaised, padding: t.spacing.lg, borderRadius: t.radius.lg, gap: t.spacing.xs }}>
          <Text variant="titleSection">{source.name}</Text>
          <Text variant="bodyRead" color="inkMuted">{strings.onboarding.import.payments(source.payments)}</Text>
        </View>
      ))}
      {done && state.sources.length > 0 ? <Text variant="bodyRead" color="attention">{strings.captureImport.review}</Text> : null}
      {saveError ? <Text variant="bodyRead" color="danger">{strings.captureImport.failed}</Text> : null}
      {state.status === 'error' ? <Button fullWidth size="lg" label={strings.captureImport.retry} onPress={startImport} /> : null}
      {/* New payments arrive on their own; an alert tells you when Mohar is closed. */}
      {done && alerts !== null && alerts !== 'unsupported' ? (
        <Button fullWidth variant="secondary" icon="Bell" disabled={alerts === 'granted'}
          label={alerts === 'granted' ? strings.captureImport.notifyDone : strings.captureImport.notify}
          onPress={() => void askAlerts()} />
      ) : null}
      <Button fullWidth size="lg" variant={done ? 'primary' : 'secondary'}
        disabled={state.status === 'running'} label={strings.balances.next} onPress={() => void finish()} />
      {/* SMS check is a tool for collecting bank formats while testing; not in release builds. */}
      {__DEV__ && state.status !== 'running' ? <Button fullWidth variant="ghost" label={strings.captureImport.check}
        onPress={() => router.push('/capture-check')} /> : null}
      {state.status !== 'running' ? <Button fullWidth variant="ghost" label={strings.captureImport.settings}
        onPress={() => router.replace('/(onboarding)/setup')} /> : null}
    </ScrollView>
  );
}
