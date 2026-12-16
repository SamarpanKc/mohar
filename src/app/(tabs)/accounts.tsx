import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addAccount, mergeAccounts, setAccountBalance } from '@/db/mutations';
import { BalanceBody, MergeBody } from '@/features/accounts/AccountSheets';
import { AccountStack } from '@/features/accounts/AccountStack';
import { AddAccountBody } from '@/features/accounts/AddAccountSheet';
import { mergeCandidates } from '@/features/accounts/labels';
import { useAccounts } from '@/features/accounts/useAccounts';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { formatMoney, maskedMoney } from '@/lib/money';
import { useSettings } from '@/lib/settings';
import { useNow } from '@/lib/useNow';
import { EmptyState, IconButton, Money, Nudge, Sheet, Text, useTheme, type SheetRef } from '@/ui';

type SheetMode = { kind: 'add' } | { kind: 'balance'; id: string } | { kind: 'merge'; id: string };

/** Screen 22 Accounts. */
export default function AccountsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const { accounts, loading } = useAccounts(monthRange(useNow()));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sheetRef = useRef<SheetRef>(null);
  const [mode, setMode] = useState<SheetMode | null>(null);
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);
  const hidden = useAmountsHidden();
  const masked = hidden || loading;
  const selected = accounts.find((a) => a.account.id === selectedId) ?? accounts[0];
  const sheetFor = mode && mode.kind !== 'add' ? accounts.find((a) => a.account.id === mode.id) : undefined;

  const open = (next: SheetMode) => {
    setMode(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const close = () => sheetRef.current?.close();

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar
        variant="title"
        title={strings.tabs.accounts}
        actions={
          <>
            {hidden ? <ShowAmounts /> : null}
            <IconButton icon="Plus" accessibilityLabel={strings.a11y.addAccount} onPress={() => open({ kind: 'add' })} />
          </>
        }
      />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.spacing.md,
          paddingTop: t.spacing.smd,
          paddingBottom: t.size.feedBottomPadding + insets.bottom,
          gap: t.spacing.smd,
        }}>
        {accounts.length === 0 && !loading ? (
          <EmptyState icon="Landmark" title={strings.accounts.emptyTitle} text={strings.accounts.emptyText} />
        ) : (
          <>
            <View style={[styles.row, { paddingHorizontal: t.spacing.xxs }]}>
              <Text variant="metaStrong" color="inkMuted" style={styles.flex}>
                {strings.accountsScreen.across(accounts.length)}
              </Text>
              <Money paisa={Math.abs(total)} size="sm" tone="inkMuted" masked={masked} direction={total < 0 ? 'reduce' : 'out'} />
            </View>
            <AccountStack
              accounts={accounts}
              selectedId={selectedId}
              onSelect={setSelectedId}
              masked={masked}
              onSetBalance={(id) => open({ kind: 'balance', id })}
              onMerge={accounts.length > 1 ? (id) => open({ kind: 'merge', id }) : undefined}
            />
            {/* The bank's number is shown; this says our sum disagreed with it. */}
            {selected?.gap ? (
              <Nudge
                tone="attention"
                icon="TriangleAlert"
                title={strings.accountsScreen.gapTitle(masked ? maskedMoney() : formatMoney(Math.abs(selected.gap)))}
                text={strings.accountsScreen.gapText(
                  selected.account.institution ?? selected.account.name,
                  masked ? maskedMoney() : formatMoney(Math.abs(selected.balance), selected.balance < 0 ? 'reduce' : 'out'),
                )}
                onPress={() => open({ kind: 'balance', id: selected.account.id })}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      <Sheet ref={sheetRef} index={-1} keyboard={mode?.kind === 'add'} onClose={() => setMode(null)}>
        {mode?.kind === 'add' ? (
          <AddAccountBody
            onClose={close}
            onSave={(input) => {
              setSelectedId(addAccount(input));
              close();
            }}
          />
        ) : mode?.kind === 'balance' && sheetFor ? (
          <BalanceBody
            summary={sheetFor}
            masked={masked}
            onClose={close}
            onSave={(balance) => {
              setAccountBalance(sheetFor.account.id, balance);
              close();
            }}
          />
        ) : mode?.kind === 'merge' && sheetFor ? (
          <MergeBody
            source={sheetFor.account}
            candidates={mergeCandidates(sheetFor.account, accounts)}
            onClose={close}
            onMerge={(targetId) => {
              mergeAccounts(sheetFor.account.id, targetId);
              setSelectedId(targetId);
              close();
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
