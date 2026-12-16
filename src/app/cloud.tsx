import { isNull } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '@/db/client';
import { syncConflicts } from '@/db/schema';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { syncNow, useSyncStatus } from '@/sync/engine';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { resolveConflict } from '@/sync/local';
import { signOut } from '@/sync/auth';
import { Button, Money, Text, useTheme } from '@/ui';

function Preview({ json }: { json: string }) {
  const t = useTheme();
  const masked = useAmountsHidden();
  let row: Record<string, unknown> = {};
  try { row = JSON.parse(json) as Record<string, unknown>; } catch { /* Invalid preview stays empty. */ }
  return <View style={{ gap: t.spacing.xs }}>
    {typeof row.name === 'string' ? <Text variant="body">{row.name}</Text> : null}
    {typeof row.amount === 'number' ? <Money paisa={Math.abs(row.amount)} direction={row.direction === 'in' ? 'in' : 'out'} size="row" masked={masked} /> : null}
    {typeof row.note === 'string' ? <Text variant="meta">{row.note}</Text> : null}
    {row.deleted_at ? <Text variant="meta" color="danger">{strings.cloud.deleted}</Text> : null}
  </View>;
}
export default function CloudScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const state = useSyncStatus();
  const masked = useAmountsHidden();
  const [failed, setFailed] = useState(false);
  const conflicts = useLiveQuery(db.select().from(syncConflicts).where(isNull(syncConflicts.resolved_at)));
  const resolve = (id: string, choice: 'phone' | 'cloud') => {
    try { resolveConflict(id, choice); void syncNow(); } catch { setFailed(true); }
  };
  return <View style={{ flex: 1, backgroundColor: t.colors.surface }}>
    <TopBar variant="detail" title={strings.cloud.title} action={masked ? <ShowAmounts /> : undefined} />
    <ScrollView contentContainerStyle={{ padding: t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      <Text variant="titleSection">{strings.cloud[state.status]}</Text>
      {state.email ? <Text variant="bodyRead">{state.email}</Text> : null}
      <Text variant="bodyRead" color="inkMuted">{strings.cloud.pending(state.pending)}</Text>
      <Text variant="bodyRead" color="inkMuted">{strings.cloud.explanation}</Text>
      {state.status === 'currencyMismatch' ? <Text variant="bodyRead">{strings.cloud.requiredCurrency(state.currency ?? '')}</Text> : null}
      <Button fullWidth size="lg" disabled={state.status === 'syncing'} label={strings.cloud.syncNow} onPress={() => void syncNow()} />
      {/* Signing in is only offered when you aren't. */}
      {state.status === 'signedOut' ? <Button fullWidth variant="secondary" label={strings.auth.signInOrCreate} onPress={() => router.push('/(onboarding)/restore')} /> : null}
      {conflicts.updatedAt === undefined && !conflicts.error ? <Text variant="meta">{strings.cloud.loading}</Text> : null}
      {conflicts.data.map(item => <View key={item.id} style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.md }}>
        <Text variant="titleSection">{strings.cloud.conflict}</Text>
        <Text variant="meta">{strings.cloud.conflictHelp}</Text>
        <Text variant="label">{strings.cloud.phoneVersion}</Text><Preview json={item.local_data} />
        <Text variant="label">{strings.cloud.cloudVersion}</Text><Preview json={item.remote_data} />
        <Button fullWidth variant="secondary" disabled={state.status === 'syncing'} label={strings.cloud.keepPhone} onPress={() => resolve(item.id, 'phone')} />
        <Button fullWidth variant="secondary" disabled={state.status === 'syncing'} label={strings.cloud.useCloud} onPress={() => resolve(item.id, 'cloud')} />
      </View>)}
      {failed || conflicts.error ? <Text variant="bodyRead" color="danger">{strings.cloud.error}</Text> : null}
      {state.status !== 'signedOut' ? <>
        <Button fullWidth variant="ghost" disabled={state.status === 'syncing'} label={strings.cloud.signOut}
          onPress={() => { void signOut().catch(() => setFailed(true)); }} />
        <Text variant="meta" color="inkMuted">{strings.cloud.signOutHelp}</Text>
      </> : null}
    </ScrollView>
  </View>;
}

