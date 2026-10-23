import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addAccount } from '@/db/mutations';
import { AccountStack } from '@/features/accounts/AccountStack';
import { AddAccountBody } from '@/features/accounts/AddAccountSheet';
import { useAccounts } from '@/features/accounts/useAccounts';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { useSettings } from '@/lib/settings';
import { EmptyState, IconButton, Money, Sheet, Text, useTheme, type SheetRef } from '@/ui';

/** Screen 22 Accounts. */
export default function AccountsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const { accounts, loading } = useAccounts(monthRange());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sheetRef = useRef<SheetRef>(null);
  const [adding, setAdding] = useState(false);
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);
  const masked = loading;

  const openAdd = () => {
    setAdding(true);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar
        variant="title"
        title={strings.tabs.accounts}
        actions={<IconButton icon="Plus" accessibilityLabel={strings.a11y.addAccount} onPress={openAdd} />}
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
            <AccountStack accounts={accounts} selectedId={selectedId} onSelect={setSelectedId} masked={masked} />
          </>
        )}
      </ScrollView>

      <Sheet ref={sheetRef} index={-1} keyboard onClose={() => setAdding(false)}>
        {adding ? (
          <AddAccountBody
            onClose={() => sheetRef.current?.close()}
            onSave={(input) => {
              setSelectedId(addAccount(input));
              sheetRef.current?.close();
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
