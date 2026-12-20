import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deletePeopleEntry } from '@/db/mutations';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { usePeople, ledgerVerb, type LedgerRow } from '@/features/people/usePeople';
import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { Divider } from '@/features/timeline/DayCard';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { formatShortDate } from '@/lib/calendar';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { formatMoney, maskedMoney } from '@/lib/money';
import { useSettings } from '@/lib/settings';
import { Avatar, Button, Icon, Money, SectionLabel, Sheet, Text, useTheme, type IconName, type SheetRef } from '@/ui';

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Screen 16 Person: balance, remind, settle, You gave / You got, history. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const masked = useAmountsHidden();
  const { people, loading } = usePeople();
  const sheetRef = useRef<SheetRef>(null);
  const [picked, setPicked] = useState<LedgerRow | null>(null);

  const summary = people.find((p) => p.person.id === id);
  // Placeholder rows while loading, so the screen never flashes empty.
  if (!summary) {
    return (
      <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
        <TopBar variant="detail" />
        {loading ? <View style={{ padding: t.spacing.md }}><TimelineSkeleton /></View> : null}
      </View>
    );
  }

  const { person, balance, entries, since } = summary;
  const owesYou = balance > 0;
  const settled = balance === 0;
  const name = firstName(person.name);

  // Running balance after each entry, newest first.
  let running = balance;
  const rows = entries.map((e) => {
    const after = running;
    running -= e.amount;
    return { entry: e, after };
  });

  const remind = () => {
    const sinceText = since ? formatShortDate(new Date(since.occurredAt)) : '';
    void Share.share({ message: strings.person.remindMessage(name, formatMoney(Math.abs(balance)), sinceText) });
  };

  // Settle all or part: the Lend or borrow sheet with the full amount filled in.
  const openSettle = () =>
    router.push({
      pathname: '/lend',
      params: { personId: person.id, mode: owesYou ? 'got' : 'gave', amount: String(Math.abs(balance)), settle: '1' },
    });
  const addMoney = (mode: 'gave' | 'got') => router.push({ pathname: '/lend', params: { personId: person.id, mode } });

  const openEntry = (entry: LedgerRow) => {
    setPicked(entry);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const closeEntry = () => sheetRef.current?.close();

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" action={masked ? <ShowAmounts /> : undefined} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.spacing.md,
          paddingBottom: insets.bottom + t.size.button.lg + t.spacing.xxl,
          gap: t.spacing.smd,
        }}>
        <View style={[styles.hero, { gap: t.spacing.xxs, paddingVertical: t.spacing.md }]}>
          <Avatar kind="person" name={person.name} hue={person.hue ?? 'sky'} size={t.size.detailAvatar + t.spacing.xs} />
          <Text variant="titleSection" align="center" accessibilityRole="header" style={{ marginTop: t.spacing.xs }}>
            {person.name}
          </Text>
          <Text variant="chip" color={settled ? 'inkMuted' : owesYou ? 'moneyIn' : 'inkMuted'}>
            {settled ? strings.person.settled : owesYou ? strings.person.owesYou : strings.person.youOwe}
          </Text>
          {settled ? null : <Money paisa={Math.abs(balance)} size="hero" tone={owesYou ? 'moneyIn' : 'ink'} masked={masked} />}
        </View>

        {settled ? null : (
          <View style={[styles.row, { gap: t.spacing.sm }]}>
            <Button label={strings.person.remind} icon="Send" variant="secondary" style={styles.flex} onPress={remind} />
            <Button label={strings.person.settle} icon="Check" style={styles.flex} onPress={openSettle} />
          </View>
        )}

        <SectionLabel>{strings.person.history}</SectionLabel>
        <View
          style={{
            backgroundColor: t.colors.surfaceRaised,
            borderRadius: t.radius.xl,
            paddingVertical: t.size.dayCardPaddingV,
            overflow: 'hidden',
          }}>
          {rows.length === 0 ? (
            <Text variant="bodyRead" color="inkMuted" align="center" style={{ padding: t.spacing.xl }}>
              {strings.person.noHistory}
            </Text>
          ) : (
            rows.map(({ entry, after }, i) => (
              <View key={entry.id}>
                {i > 0 ? <Divider /> : null}
                <HistoryRow entry={entry} after={after} name={name} masked={masked} onPress={() => openEntry(entry)} />
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.row,
          styles.bar,
          {
            gap: t.spacing.sm,
            paddingHorizontal: t.spacing.md,
            paddingTop: t.spacing.sm,
            paddingBottom: insets.bottom + t.spacing.sm,
            backgroundColor: t.colors.surface,
          },
        ]}>
        <Button label={strings.lend.gave} icon="ArrowUpRight" variant="secondary" size="lg" style={styles.flex} onPress={() => addMoney('gave')} />
        <Button label={strings.lend.got} icon="ArrowDownLeft" variant="secondary" size="lg" style={styles.flex} onPress={() => addMoney('got')} />
      </View>

      <Sheet ref={sheetRef} index={-1} onClose={() => setPicked(null)}>
        {picked ? (
          <View style={{ gap: t.spacing.md }}>
            <SheetTitle title={strings.person.entryTitle} onClose={closeEntry} />
            <PickerCard flush>
              {picked.transactionId ? (
                <PickerRow
                  title={strings.person.openPayment}
                  onPress={() => {
                    const txn = picked.transactionId;
                    closeEntry();
                    if (txn) router.push(`/payment/${txn}`);
                  }}
                />
              ) : (
                <PickerRow
                  title={strings.person.changeEntry}
                  onPress={() => {
                    const entryId = picked.id;
                    closeEntry();
                    router.push({ pathname: '/lend', params: { personId: person.id, entryId } });
                  }}
                />
              )}
            </PickerCard>
            {picked.transactionId ? (
              <Text variant="meta" color="inkMuted">
                {strings.person.deleteWithPayment}
              </Text>
            ) : null}
            <Button
              label={strings.person.deleteEntry(masked ? maskedMoney() : formatMoney(Math.abs(picked.amount)))}
              icon="Trash2"
              variant="danger"
              size="lg"
              fullWidth
              onPress={() => {
                deletePeopleEntry(picked.id);
                closeEntry();
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function HistoryRow({
  entry,
  after,
  name,
  masked,
  onPress,
}: {
  entry: LedgerRow;
  after: number;
  name: string;
  masked: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const verb = ledgerVerb(entry.kind, entry.amount);
  const icon: IconName =
    verb === 'lent' || verb === 'youPaidBack' ? 'ArrowUpRight' : verb === 'split' ? 'Split' : 'ArrowDownLeft';
  const title =
    verb === 'lent'
      ? strings.person.youLent
      : verb === 'borrowed'
        ? strings.person.youBorrowed
        : verb === 'paidBack'
          ? strings.person.paidBack(name)
          : verb === 'youPaidBack'
            ? strings.person.youPaidBack
            : verb === 'split'
              ? strings.person.split(entry.note ?? '')
              : strings.person.adjustment;
  const meta = [
    formatShortDate(new Date(entry.occurredAt)),
    entry.account ?? (entry.transactionId ? null : strings.person.noteOnly),
    entry.note,
  ].filter(Boolean).join(' · ');
  const increases = entry.amount > 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, meta].filter(Boolean).join(', ')}
      onPress={onPress}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [
        styles.row,
        { minHeight: t.size.rowMinHeight, paddingVertical: t.size.row.paddingV, paddingHorizontal: t.size.row.paddingH, gap: t.spacing.smd },
        pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
      ]}>
      <View
        style={[
          styles.tile,
          { width: t.size.avatar, height: t.size.avatar, borderRadius: t.radius.avatarSquare, backgroundColor: t.colors.surfaceSunken },
        ]}>
        <Icon name={icon} size={22} color="inkMuted" strokeWidth={2} />
      </View>
      <View style={[styles.flex, { gap: t.size.gap.tight }]}>
        <Text variant="body" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="meta" color="inkMuted" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <View style={[styles.end, { gap: t.size.gap.tight }]}>
        <Money paisa={Math.abs(entry.amount)} size="row" direction={increases ? 'in' : 'reduce'} masked={masked} />
        <Text variant="metaSm" color="inkSubtle">
          {strings.person.balance(masked ? maskedMoney() : formatMoney(Math.abs(after)))}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  end: { alignItems: 'flex-end' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
