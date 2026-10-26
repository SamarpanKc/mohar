import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mergeAccounts, setAccountBalance } from '@/db/mutations';
import { BalanceBody, MergeBody } from '@/features/accounts/AccountSheets';
import { accountSubtitle, balanceSourceLabel, mergeCandidates } from '@/features/accounts/labels';
import { useAccounts, type AccountSummary } from '@/features/accounts/useAccounts';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { Button, Money, Sheet, SkeletonRow, Text, useTheme, type SheetRef } from '@/ui';

type SheetMode = { kind: 'balance' | 'merge'; id: string };

/**
 * After the import: every account found, with the balance from its latest bank
 * SMS. You only type what is missing or wrong (wallets, cash), so the first
 * numbers you see are right.
 */
export default function BalancesScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const { accounts, loading } = useAccounts(monthRange());
  const sheetRef = useRef<SheetRef>(null);
  const [mode, setMode] = useState<SheetMode | null>(null);
  const s = strings.balances;
  const sheetFor = mode ? accounts.find((a) => a.account.id === mode.id) : undefined;
  // Cash last: it is the one nobody's SMS knows.
  const ordered = [...accounts.filter((a) => a.account.kind !== 'cash'), ...accounts.filter((a) => a.account.kind === 'cash')];

  const open = (next: SheetMode) => {
    setMode(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const close = () => sheetRef.current?.close();

  const row = (summary: AccountSummary) => {
    const { account, source } = summary;
    const cash = account.kind === 'cash';
    const sameBank = mergeCandidates(account, accounts).find((c) => c.account.institution === account.institution);
    return (
      <View key={account.id} style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.lg, gap: t.spacing.xs }}>
        <Text variant="titleSection">{cash ? s.cash : account.name}</Text>
        <Text variant="meta" color="inkMuted">{cash ? s.cashText : accountSubtitle(account.kind, account.last4)}</Text>
        <Money paisa={Math.abs(summary.balance)} size="card" direction={summary.balance < 0 ? 'reduce' : 'out'} />
        {cash && source.kind === 'sum' ? null : <Text variant="meta" color="inkMuted">{balanceSourceLabel(summary)}</Text>}
        <Button
          variant="secondary"
          label={source.kind === 'sum' ? s.enter : s.change}
          onPress={() => open({ kind: 'balance', id: account.id })}
        />
        {sameBank && !cash ? (
          <Button variant="ghost" size="sm" label={s.sameAs(sameBank.account.name + (sameBank.account.last4 ? ` ••${sameBank.account.last4}` : ''))}
            onPress={() => open({ kind: 'merge', id: account.id })} />
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.surface }}>
      <ScrollView contentContainerStyle={{ padding: t.spacing.xl, paddingTop: inset.top + t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.md }}>
        <OnboardingProgress step={5} />
        <Text variant="titleScreen">{s.title}</Text>
        <Text variant="bodyRead" color="inkMuted">{s.text}</Text>
        {loading ? <SkeletonRow /> : ordered.map(row)}
        <Button fullWidth size="lg" label={s.done} onPress={() => router.replace('/(tabs)')} />
      </ScrollView>
      <Sheet ref={sheetRef} index={-1} onClose={() => setMode(null)}>
        {mode?.kind === 'balance' && sheetFor ? (
          <BalanceBody summary={sheetFor} onClose={close} onSave={(balance) => { setAccountBalance(sheetFor.account.id, balance); close(); }} />
        ) : mode?.kind === 'merge' && sheetFor ? (
          <MergeBody source={sheetFor.account} candidates={mergeCandidates(sheetFor.account, accounts)} onClose={close}
            onMerge={(targetId) => { mergeAccounts(sheetFor.account.id, targetId); close(); }} />
        ) : null}
      </Sheet>
    </View>
  );
}
