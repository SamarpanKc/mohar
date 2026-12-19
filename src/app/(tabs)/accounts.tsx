import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addAccount, mergeAccounts, removeAccount, restoreAccount, setAccountBalance } from '@/db/mutations';
import { BalanceBody, ColourBody, MergeBody, MoreBody, RemoveBody } from '@/features/accounts/AccountSheets';
import { AccountStack, paletteFor } from '@/features/accounts/AccountStack';
import { AddAccountBody } from '@/features/accounts/AddAccountSheet';
import { EMPTY_DECK, nextDeck } from '@/features/accounts/deck';
import { accountTitle, mergeCandidates } from '@/features/accounts/labels';
import { useAccounts } from '@/features/accounts/useAccounts';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { offerUndo } from '@/features/navigation/undo';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { formatMoney, maskedMoney } from '@/lib/money';
import { updateSettings, useSettings } from '@/lib/settings';
import { useNow } from '@/lib/useNow';
import { EmptyState, IconButton, Money, Nudge, Sheet, Text, useTheme, type SheetRef } from '@/ui';

type SheetMode = { kind: 'add' } | { kind: 'balance' | 'colour' | 'merge' | 'more' | 'remove'; id: string };

/** Screen 22 Accounts. */
export default function AccountsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { accountColors } = useSettings();
  const { accounts, loading } = useAccounts(monthRange(useNow()));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sheetRef = useRef<SheetRef>(null);
  const [mode, setMode] = useState<SheetMode | null>(null);
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);
  const hidden = useAmountsHidden();
  const masked = hidden || loading;
  // Kept between renders, so the cards don't swap places when the list is re-sorted.
  const [lastDeck, setDeck] = useState(EMPTY_DECK);
  const deck = nextDeck(lastDeck, accounts.map((a) => a.account.id), selectedId);
  if (deck !== lastDeck) setDeck(deck);
  const selected = accounts.find((a) => a.account.id === deck.front);
  /** Confirmed, waiting for the sheet to close so the card can be seen leaving. */
  const confirmedId = useRef<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const sheetFor = mode && mode.kind !== 'add' ? accounts.find((a) => a.account.id === mode.id) : undefined;

  const open = (next: SheetMode) => {
    setMode(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const close = () => sheetRef.current?.close();

  const sheetClosed = () => {
    setMode(null);
    setLeavingId(confirmedId.current);
    confirmedId.current = null;
  };
  const cardLeft = (id: string) => {
    const gone = accounts.find((a) => a.account.id === id);
    setLeavingId(null);
    if (!gone) return;
    removeAccount(id);
    offerUndo(strings.accountsScreen.removed(accountTitle(gone.account)), () => {
      restoreAccount(id);
      setSelectedId(id);
    });
  };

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
              deck={deck}
              onFront={setSelectedId}
              leavingId={leavingId}
              onLeft={cardLeft}
              masked={masked}
              onSetBalance={(id) => open({ kind: 'balance', id })}
              onColour={(id) => open({ kind: 'colour', id })}
              onMore={(id) => open({ kind: 'more', id })}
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

      <Sheet ref={sheetRef} index={-1} keyboard={mode?.kind === 'add'} onClose={sheetClosed}>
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
        ) : mode?.kind === 'colour' && sheetFor ? (
          <ColourBody
            account={sheetFor.account}
            current={paletteFor(accounts.map((a) => a.account), accountColors).get(sheetFor.account.id) ?? 'ocean'}
            picked={accountColors[sheetFor.account.id] !== undefined}
            onClose={close}
            onPick={(palette) => {
              const { [sheetFor.account.id]: _old, ...rest } = accountColors;
              void updateSettings({ accountColors: palette ? { ...rest, [sheetFor.account.id]: palette } : rest });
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
        ) : mode?.kind === 'more' && sheetFor ? (
          <MoreBody
            account={sheetFor.account}
            onClose={close}
            onMerge={accounts.length > 1 ? () => setMode({ kind: 'merge', id: sheetFor.account.id }) : undefined}
            onRemove={() => setMode({ kind: 'remove', id: sheetFor.account.id })}
          />
        ) : mode?.kind === 'remove' && sheetFor ? (
          <RemoveBody
            summary={sheetFor}
            masked={masked}
            onClose={close}
            onRemove={() => {
              confirmedId.current = sheetFor.account.id;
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
