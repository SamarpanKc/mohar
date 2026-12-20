import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import type { Category } from '@/db/schema';
import { AccountPicker } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, applyKey } from '@/features/quick-add/amount';
import { CategoryPicker } from '@/features/quick-add/CategoryPicker';
import { FieldRow } from '@/features/quick-add/FieldRow';
import { PartyPicker } from '@/features/quick-add/PartyPicker';
import { saveQuickAdd, type PartyChoice } from '@/features/quick-add/save';
import {
  defaultAccount,
  findById,
  lastCategoryByParty,
  topCategories,
  useQuickAddData,
} from '@/features/quick-add/useQuickAddData';
import { highlightTransaction } from '@/features/timeline/highlight';
import { t as strings } from '@/i18n/en';
import { formatAccount } from '@/lib/accounts';
import { track } from '@/lib/analytics';
import { formatMoney } from '@/lib/money';
import {
  Button,
  Chip,
  Keypad,
  Nudge,
  SegmentedControl,
  Sheet,
  useTheme,
  type KeypadKey,
  type SheetRef,
} from '@/ui';

type Mode = 'paid' | 'received';
type Picker = 'party' | 'account' | 'category' | null;

/** Screen 09 Quick add: a bottom sheet over the timeline. Manual entry, offline. */
export default function QuickAddScreen() {
  const t = useTheme();
  const data = useQuickAddData();
  const mainRef = useRef<SheetRef>(null);
  const pickerRef = useRef<SheetRef>(null);
  const leaving = useRef(false);

  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'received' ? 'received' : 'paid');
  const [text, setText] = useState('');
  const [party, setParty] = useState<PartyChoice | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [chosenCategoryId, setChosenCategoryId] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const received = mode === 'received';
  const direction = received ? 'in' : 'out';
  const paisa = amountPaisa(text);
  const partyId = party?.kind === 'existing' ? party.id : null;

  const account = findById(data.accounts, accountId) ?? defaultAccount(data);
  const top = topCategories(data, direction, partyId);
  const partyDefault =
    partyId ? findById(data.categories, data.parties.find((p) => p.id === partyId)?.default_category_id) : undefined;
  const chosen = findById(data.categories, chosenCategoryId) ?? partyDefault;
  const chips: Category[] =
    chosen && chosen.direction === direction && !top.some((c) => c.id === chosen.id)
      ? [chosen, ...top.slice(0, top.length - 1)]
      : top;
  const category = chosen && chips.some((c) => c.id === chosen.id) ? chosen : chips[0] ?? null;
  const canSave = paisa > 0 && party !== null && !saving;
  const amountText = formatMoney(paisa, direction);

  const lastCategory = lastCategoryByParty(data);
  const recentIds = [...new Set(data.usage.map((u) => u.counterpartyId).filter((id): id is string => !!id))];

  const close = useCallback(() => {
    if (leaving.current) return;
    mainRef.current?.close();
  }, []);

  const onMainClosed = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (router.canGoBack()) router.back();
  }, []);

  const openPicker = (next: Exclude<Picker, null>) => {
    setPicker(next);
    requestAnimationFrame(() => pickerRef.current?.snapToIndex(0));
  };
  const closePicker = () => pickerRef.current?.close();

  // Android back closes a sub-sheet first, then the main sheet.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (picker) {
          pickerRef.current?.close();
          return true;
        }
        close();
        return true;
      });
      return () => sub.remove();
    }, [picker, close]),
  );

  const onKey = (key: KeypadKey) => setText((current) => applyKey(current, key));

  const onModeChange = (next: Mode) => {
    setMode(next);
    setChosenCategoryId(null);
  };

  const onSave = () => {
    if (!canSave || !party) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const id = saveQuickAdd({ direction, amount: paisa, party, accountId: account?.id ?? null, category });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      highlightTransaction(id);
      track('transaction_added', { direction });
      close();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  };

  const footer = (
    <Button
      label={paisa > 0 ? strings.quickAdd.save(amountText) : strings.quickAdd.saveEmpty}
      size="lg"
      fullWidth
      disabled={!canSave}
      onPress={onSave}
    />
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      <Sheet ref={mainRef} index={0} onClose={onMainClosed} footer={footer}>
        <SegmentedControl<Mode>
          options={[
            { value: 'paid', label: strings.quickAdd.paid },
            { value: 'received', label: strings.quickAdd.received },
          ]}
          value={mode}
          onChange={onModeChange}
        />

        <AmountDisplay text={text} received={received} />

        {saveFailed ? <Nudge tone="danger" icon="TriangleAlert" title={strings.quickAdd.saveError} /> : null}

        <View>
          <FieldRow
            first
            label={received ? strings.quickAdd.from : strings.quickAdd.to}
            value={party?.name ?? null}
            placeholder={received ? strings.quickAdd.partyPlaceholderReceived : strings.quickAdd.partyPlaceholderPaid}
            onPress={() => openPicker('party')}
          />
          <FieldRow
            label={strings.quickAdd.with}
            value={account ? formatAccount(account) : null}
            onPress={() => openPicker('account')}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: t.spacing.xs }}
          style={{ marginHorizontal: -t.spacing.lg }}>
          <View style={{ width: t.spacing.lg - t.spacing.xs }} />
          {chips.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              state={c.id === category?.id ? 'selected' : 'default'}
              onPress={() => setChosenCategoryId(c.id)}
            />
          ))}
          <Chip label={strings.quickAdd.more} onPress={() => openPicker('category')} />
          <View style={{ width: t.spacing.lg - t.spacing.xs }} />
        </ScrollView>

        <Keypad onKey={onKey} onClear={() => setText('')} />
      </Sheet>

      <Sheet
        ref={pickerRef}
        index={-1}
        onClose={() => setPicker(null)}
        scroll
        keyboard={picker === 'party'}
        fullHeight={picker === 'party'}>
        {picker === 'party' ? (
          <PartyPicker
            received={received}
            parties={data.parties}
            recentIds={recentIds}
            lastCategory={lastCategory}
            selected={party}
            onClose={closePicker}
            onPick={(p) => {
              setParty(p);
              setChosenCategoryId(null);
              closePicker();
            }}
          />
        ) : picker === 'account' ? (
          <AccountPicker
            received={received}
            accounts={data.accounts}
            selectedId={account?.id ?? null}
            onClose={closePicker}
            onPick={(a) => {
              setAccountId(a.id);
              closePicker();
            }}
          />
        ) : picker === 'category' ? (
          <CategoryPicker
            categories={data.categories.filter((c) => c.direction === direction)}
            selectedId={category?.id ?? null}
            onClose={closePicker}
            onPick={(c) => {
              setChosenCategoryId(c.id);
              closePicker();
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

