import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { addPersonMoney, updatePeopleEntry } from '@/db/mutations';
import { DateSheetBody } from '@/features/payment/DateSheet';
import { TextFieldSheetBody } from '@/features/payment/NoteSheet';
import { balanceAfter, dayFromKey, type MoneyWay } from '@/features/people/ledger';
import { usePeople } from '@/features/people/usePeople';
import { AccountPicker, SheetTitle } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, amountText, applyKey } from '@/features/quick-add/amount';
import { FieldRow } from '@/features/quick-add/FieldRow';
import { PartyPicker } from '@/features/quick-add/PartyPicker';
import { ActionTile, PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import type { PartyChoice } from '@/features/quick-add/save';
import { defaultAccount, findById, lastCategoryByParty, useQuickAddData } from '@/features/quick-add/useQuickAddData';
import { highlightTransaction } from '@/features/timeline/highlight';
import { t as strings } from '@/i18n/en';
import { formatAccount } from '@/lib/accounts';
import { track } from '@/lib/analytics';
import { addDays, dayKey, formatShortDate, formatWhen } from '@/lib/calendar';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { formatMoney, maskedMoney } from '@/lib/money';
import { Button, Chip, Keypad, Nudge, SegmentedControl, Sheet, Text, useTheme, type KeypadKey, type SheetRef } from '@/ui';

type Picker = 'person' | 'account' | 'date' | 'note' | 'due' | null;
/** Where the money went: one of your accounts, or nowhere ("Just keep a note"). */
type Through = { kind: 'account'; id: string | null } | { kind: 'note' };

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * Lend or borrow: "You gave" / "You got" with a person, from the + button or a
 * person's page. Also settles all or part of a balance (settle=1) and changes a
 * note-only entry (entryId). A bottom sheet over the screen below, like Quick add.
 */
export default function LendScreen() {
  const t = useTheme();
  const data = useQuickAddData();
  const { people } = usePeople();
  const masked = useAmountsHidden();
  const mainRef = useRef<SheetRef>(null);
  const pickerRef = useRef<SheetRef>(null);
  const leaving = useRef(false);
  const openPerson = useRef<string | null>(null);

  const params = useLocalSearchParams<{ personId?: string; mode?: string; amount?: string; settle?: string; entryId?: string }>();
  const settling = params.settle === '1';
  const editing = params.entryId ?? null;
  const fromPlus = !params.personId && !editing;

  const [way, setWay] = useState<MoneyWay>(params.mode === 'got' ? 'got' : 'gave');
  const [text, setText] = useState(() => {
    const preset = Number(params.amount);
    return Number.isSafeInteger(preset) && preset > 0 ? amountText(preset) : '';
  });
  const [person, setPerson] = useState<PartyChoice | null>(null);
  const [through, setThrough] = useState<Through>({ kind: 'account', id: null });
  const [when, setWhen] = useState(() => new Date());
  const [note, setNote] = useState('');
  const [dueOn, setDueOn] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  // Opened once per visit; where from, never who or how much.
  useEffect(() => {
    track('lend_opened', { from: editing ? 'edit' : settling ? 'settle' : fromPlus ? 'plus' : 'person' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The person from the page you came from, once the data is in.
  const presetId = params.personId;
  const preset = presetId ? data.parties.find((p) => p.id === presetId) : undefined;
  useEffect(() => {
    if (preset && !person) setPerson({ kind: 'existing', id: preset.id, name: preset.name, partyKind: preset.kind });
  }, [preset, person]);

  // Changing an entry: fill in what it says, once.
  const entry = editing ? people.flatMap((p) => p.entries).find((e) => e.id === editing) : undefined;
  const filled = useRef(false);
  useEffect(() => {
    if (!entry || filled.current) return;
    filled.current = true;
    setWay(entry.amount > 0 ? 'gave' : 'got');
    setText(amountText(Math.abs(entry.amount)));
    setWhen(new Date(entry.occurredAt));
    setNote(entry.note ?? '');
    setThrough({ kind: 'note' });
    const owner = data.parties.find((p) => p.id === entry.counterpartyId);
    if (owner) setPerson({ kind: 'existing', id: owner.id, name: owner.name, partyKind: owner.kind });
  }, [entry, data.parties]);

  const paisa = amountPaisa(text);
  const got = way === 'got';
  const personId = person?.kind === 'existing' ? person.id : null;
  const summary = personId ? people.find((p) => p.person.id === personId) : undefined;
  // What they owe you before this money; a changed entry leaves itself out.
  const balance = (summary?.balance ?? 0) - (entry ? entry.amount : 0);
  const name = person ? firstName(person.name) : '';
  const account = through.kind === 'account' ? findById(data.accounts, through.id) ?? defaultAccount(data) : undefined;
  const canSave = paisa > 0 && person !== null && !saving;
  const show = (minor: number) => (masked ? maskedMoney() : formatMoney(minor));

  const after = balanceAfter(way, paisa, balance);
  const preview = !person || paisa <= 0
    ? null
    : after > 0
      ? strings.lend.willOweYou(name, show(after))
      : after < 0
        ? strings.lend.youWillOwe(name, show(-after))
        : strings.lend.allSettled(name);

  const title = editing
    ? strings.lend.changeTitle
    : settling && person
      ? strings.person.settleTitle(name)
      : strings.lend.title;
  const saveLabel = paisa <= 0
    ? strings.lend.saveEmpty
    : editing
      ? strings.lend.change(formatMoney(paisa))
      : settling && person
        ? got
          ? strings.person.settleTheyPay(name, formatMoney(paisa))
          : strings.person.settleYouPay(name, formatMoney(paisa))
        : strings.lend.save(formatMoney(paisa));

  const lastCategory = lastCategoryByParty(data);
  const recentIds = [...new Set(data.usage.map((u) => u.counterpartyId).filter((id): id is string => !!id))];
  const balanceMeta = (id: string) => {
    const b = people.find((p) => p.person.id === id)?.balance ?? 0;
    if (b === 0) return strings.peopleScreen.settledTag;
    return `${b > 0 ? strings.peopleScreen.owesYouTag : strings.peopleScreen.youOweTag} ${show(Math.abs(b))}`;
  };

  const close = useCallback(() => {
    if (leaving.current) return;
    mainRef.current?.close();
  }, []);

  const onMainClosed = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    // From the + button, land on the person's page so the new balance shows.
    const next = openPerson.current;
    if (next) router.replace(`/person/${next}`);
    else if (router.canGoBack()) router.back();
  }, []);

  const openPicker = (next: Exclude<Picker, null>) => {
    setPicker(next);
    requestAnimationFrame(() => pickerRef.current?.snapToIndex(0));
  };
  const closePicker = () => pickerRef.current?.close();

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

  const onSave = () => {
    if (!canSave || !person) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const cleanNote = note.trim() || null;
      if (editing) {
        updatePeopleEntry(editing, { amount: paisa, occurred_at: when.toISOString(), note: cleanNote });
      } else {
        const saved = addPersonMoney({
          person: person.kind === 'existing' ? { id: person.id } : { name: person.name },
          way,
          amount: paisa,
          accountId: account?.id ?? null,
          noteOnly: through.kind === 'note',
          occurredAt: when.toISOString(),
          note: cleanNote,
          dueOn: settling ? null : dueOn,
        });
        if (saved.transactionId) highlightTransaction(saved.transactionId);
        if (fromPlus) openPerson.current = saved.personId;
      }
      track('lend_saved', { way, settle: settling, edit: editing !== null });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      close();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  };

  const throughValue = through.kind === 'note' ? strings.lend.noteOnly : account ? formatAccount(account) : null;
  const dueChoices: { label: string; day: string | null }[] = [
    { label: strings.lend.inAWeek, day: dayKey(addDays(new Date(), 7)) },
    { label: strings.lend.inTwoWeeks, day: dayKey(addDays(new Date(), 14)) },
    { label: strings.lend.inAMonth, day: dayKey(addDays(new Date(), 30)) },
    { label: strings.lend.clearPayBack, day: null },
  ];

  return (
    <View style={StyleSheet.absoluteFill}>
      <Sheet
        ref={mainRef}
        index={0}
        onClose={onMainClosed}
        footer={<Button label={saveLabel} size="lg" fullWidth disabled={!canSave} onPress={onSave} />}>
        {settling || editing ? (
          <Text variant="titleSheet" accessibilityRole="header">
            {title}
          </Text>
        ) : (
          <SegmentedControl<MoneyWay>
            options={[
              { value: 'gave', label: strings.lend.gave },
              { value: 'got', label: strings.lend.got },
            ]}
            value={way}
            onChange={setWay}
          />
        )}

        <AmountDisplay text={text} received={got} />
        {preview ? (
          <Text variant="meta" color={after > 0 ? 'moneyIn' : 'inkMuted'} align="center" accessibilityLiveRegion="polite">
            {preview}
          </Text>
        ) : null}

        {saveFailed ? <Nudge tone="danger" icon="TriangleAlert" title={strings.quickAdd.saveError} /> : null}

        <View>
          <FieldRow
            first
            label={strings.lend.who}
            value={person?.name ?? null}
            placeholder={strings.lend.whoPlaceholder}
            onPress={() => (presetId || editing ? undefined : openPicker('person'))}
          />
          {editing ? null : (
            <FieldRow label={got ? strings.lend.into : strings.lend.from} value={throughValue} onPress={() => openPicker('account')} />
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: t.spacing.xs }}
          style={{ marginHorizontal: -t.spacing.lg }}>
          <View style={{ width: t.spacing.lg - t.spacing.xs }} />
          {settling && summary && summary.balance !== 0 ? (
            <Chip
              label={strings.lend.full(show(Math.abs(summary.balance)))}
              state={paisa === Math.abs(summary.balance) ? 'selected' : 'default'}
              onPress={() => setText(amountText(Math.abs(summary.balance)))}
            />
          ) : null}
          <Chip icon="Calendar" label={formatWhen(when)} onPress={() => openPicker('date')} />
          <Chip icon="Pencil" label={note.trim() || strings.lend.addNote} state={note.trim() ? 'selected' : 'default'} onPress={() => openPicker('note')} />
          {settling || editing ? null : (
            <Chip
              icon="Clock"
              label={dueOn ? strings.lend.payBackOn(formatShortDate(dayFromKey(dueOn))) : strings.lend.payBackBy}
              state={dueOn ? 'selected' : 'default'}
              onPress={() => openPicker('due')}
            />
          )}
          <View style={{ width: t.spacing.lg - t.spacing.xs }} />
        </ScrollView>

        <Keypad onKey={onKey} onClear={() => setText('')} />
      </Sheet>

      <Sheet
        ref={pickerRef}
        index={-1}
        onClose={() => setPicker(null)}
        scroll={picker === 'person' || picker === 'account'}
        keyboard={picker === 'person' || picker === 'note'}
        fullHeight={picker === 'person'}>
        {picker === 'person' ? (
          <PartyPicker
            peopleOnly
            received={got}
            parties={data.parties}
            recentIds={recentIds}
            lastCategory={lastCategory}
            selected={person}
            meta={(p) => balanceMeta(p.id)}
            onClose={closePicker}
            onPick={(p) => {
              setPerson(p);
              closePicker();
            }}
          />
        ) : picker === 'account' ? (
          <AccountPicker
            received={got}
            accounts={data.accounts}
            selectedId={through.kind === 'account' ? account?.id ?? null : null}
            onClose={closePicker}
            onPick={(a) => {
              setThrough({ kind: 'account', id: a.id });
              closePicker();
            }}
            footer={
              <PickerCard flush>
                <PickerRow
                  leading={<ActionTile icon="FileText" />}
                  title={strings.lend.noteOnly}
                  meta={strings.lend.noteOnlyHint}
                  selected={through.kind === 'note'}
                  onPress={() => {
                    setThrough({ kind: 'note' });
                    closePicker();
                  }}
                />
              </PickerCard>
            }
          />
        ) : picker === 'date' ? (
          <DateSheetBody
            initial={when}
            onClose={closePicker}
            onSave={(d) => {
              setWhen(d);
              closePicker();
            }}
          />
        ) : picker === 'note' ? (
          <TextFieldSheetBody
            title={strings.lend.noteTitle}
            initial={note}
            placeholder={strings.lend.notePlaceholder}
            onClose={closePicker}
            onSave={(value) => {
              setNote(value);
              closePicker();
            }}
          />
        ) : picker === 'due' ? (
          <View style={{ gap: t.spacing.md }}>
            <SheetTitle title={strings.lend.payBackTitle} onClose={closePicker} />
            <PickerCard flush>
              {dueChoices.map((c) => (
                <PickerRow
                  key={c.label}
                  title={c.label}
                  meta={c.day ? formatShortDate(dayFromKey(c.day)) : null}
                  selected={c.day === dueOn}
                  onPress={() => {
                    setDueOn(c.day);
                    closePicker();
                  }}
                />
              ))}
            </PickerCard>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
