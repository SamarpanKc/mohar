import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { startImport, useImport } from '@/features/onboarding/importer';
import { t as strings } from '@/i18n/en';
import { updateSettings } from '@/lib/settings';
import { Button, Icon, Text, useTheme } from '@/ui';

export default function ImportScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const state = useImport();
  const [saveError, setSaveError] = useState(false);
  useEffect(() => { startImport(); }, []);
  const finish = async () => {
    try { await updateSettings({ onboarded: true }); router.replace('/(tabs)'); }
    catch { setSaveError(true); }
  };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.colors.surface }}
      contentContainerStyle={{ flexGrow: 1, padding: t.spacing.xl, paddingTop: inset.top + t.spacing.xl,
        paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      <Icon name="MessageSquareText" color="brandText" />
      <Text variant="titleScreen">{state.status === 'done' ? strings.captureImport.done : strings.onboarding.import.title(state.daysTotal)}</Text>
      <Text variant="bodyRead" color="inkMuted">{strings.captureImport.scope}</Text>
      <Text variant="amountHero">{Math.round(state.daysDone / state.daysTotal * 100)}%</Text>
      <Text variant="bodyRead" accessibilityLiveRegion="polite">{strings.onboarding.import.daysOf(state.daysDone, state.daysTotal)}</Text>
      <Text variant="meta" color="inkMuted">{strings.captureImport.stats(state.scanned, state.skipped, state.duplicates)}</Text>
      {state.error ? <Text variant="bodyRead" color="danger">{strings.captureImport[state.error]}</Text> : null}
      {state.sources.length === 0 ? <Text variant="bodyRead" color="inkMuted">
        {state.status === 'done' ? strings.captureImport.empty : state.status === 'running' ? strings.captureImport.scanning : strings.captureImport.review}
      </Text> : state.sources.map(source => (
        <View key={source.id} style={{ backgroundColor: t.colors.surfaceRaised, padding: t.spacing.lg, borderRadius: t.radius.lg, gap: t.spacing.xs }}>
          <Text variant="titleSection">{source.name}</Text>
          <Text variant="bodyRead" color="inkMuted">{strings.onboarding.import.payments(source.payments)}</Text>
        </View>
      ))}
      {state.status === 'done' && state.sources.length > 0 ? <Text variant="bodyRead" color="attention">{strings.captureImport.review}</Text> : null}
      {saveError ? <Text variant="bodyRead" color="danger">{strings.captureImport.failed}</Text> : null}
      {state.status === 'error' ? <Button fullWidth size="lg" label={strings.captureImport.retry} onPress={startImport} /> : null}
      <Button fullWidth size="lg" variant={state.status === 'done' ? 'primary' : 'secondary'}
        disabled={state.status === 'running'} label={strings.onboarding.import.finished} onPress={() => void finish()} />
      {state.status !== 'running' ? <Button fullWidth variant="ghost" label={strings.captureImport.settings}
        onPress={() => router.replace('/(onboarding)/setup')} /> : null}
    </ScrollView>
  );
}

