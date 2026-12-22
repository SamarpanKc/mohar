import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { readAccountCopy, useAccountCopy } from '@/sync/engine';
import { signOutOfAccount } from '@/sync/profile';
import { Button, Text, useTheme } from '@/ui';

/** What the account keeps, and what never leaves the phone. */
export default function CloudScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const state = useAccountCopy();
  const [failed, setFailed] = useState(false);
  const copy = strings.cloud;
  return <View style={{ flex: 1, backgroundColor: t.colors.surface }}>
    <TopBar variant="detail" title={copy.title} />
    <ScrollView contentContainerStyle={{ padding: t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      <Text variant="titleSection" accessibilityLiveRegion="polite">{copy[state.status]}</Text>
      {state.email ? <Text variant="bodyRead">{state.email}</Text> : null}
      {state.status === 'currencyMismatch' ? <Text variant="bodyRead">{copy.requiredCurrency(state.currency ?? '')}</Text> : null}
      <Text variant="bodyRead" color="inkMuted">{copy.keeps}</Text>
      <Text variant="bodyRead" color="inkMuted">{copy.never}</Text>
      {state.status === 'error' || state.status === 'currencyMismatch'
        ? <Button fullWidth size="lg" label={copy.retry} onPress={() => void readAccountCopy()} /> : null}
      {/* Signing in is only offered when you aren't. */}
      {state.status === 'signedOut' ? <Button fullWidth variant="secondary" label={strings.auth.signInOrCreate} onPress={() => router.push('/(onboarding)/restore')} /> : <>
        <Button fullWidth variant="ghost" disabled={state.status === 'reading'} label={copy.signOut}
          onPress={() => { void signOutOfAccount().catch(() => setFailed(true)); }} />
        <Text variant="meta" color="inkMuted">{copy.signOutHelp}</Text>
      </>}
      {failed ? <Text variant="bodyRead" color="danger">{strings.profile.signOutFailed}</Text> : null}
    </ScrollView>
  </View>;
}
