import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addPerson } from '@/db/mutations';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { TextFieldSheetBody } from '@/features/payment/NoteSheet';
import { PersonRow } from '@/features/people/PersonRow';
import { usePeople } from '@/features/people/usePeople';
import { Divider } from '@/features/timeline/DayCard';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { useSettings } from '@/lib/settings';
import { EmptyState, IconButton, Money, SegmentedControl, Sheet, SkeletonRow, Text, useTheme, type SheetRef } from '@/ui';

type Filter = 'all' | 'owe' | 'owed';

/** Screen 15 People. */
export default function PeopleScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const masked = useAmountsHidden();
  const { people, loading } = usePeople();
  const [filter, setFilter] = useState<Filter>('all');
  const sheetRef = useRef<SheetRef>(null);
  const [adding, setAdding] = useState(false);

  const owedToYou = people.filter((p) => p.balance > 0);
  const youOwe = people.filter((p) => p.balance < 0);
  const shown = filter === 'owe' ? owedToYou : filter === 'owed' ? youOwe : people;
  const sum = (list: typeof people) => list.reduce((s, p) => s + Math.abs(p.balance), 0);

  const openAdd = () => {
    setAdding(true);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar
        variant="title"
        title={strings.tabs.people}
        actions={
          <>
            {masked ? <ShowAmounts /> : null}
            <IconButton icon="UserPlus" accessibilityLabel={strings.a11y.addPerson} onPress={openAdd} />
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
        {people.length === 0 && !loading ? (
          <EmptyState
            icon="Users"
            title={strings.people.emptyTitle}
            text={strings.people.emptyText}
            action={{ label: strings.peopleScreen.addTitle, icon: 'UserPlus', onPress: openAdd }}
          />
        ) : (
          <>
            <View style={[styles.row, { gap: t.spacing.sm }]}>
              <StatTile label={strings.peopleScreen.owedToYou} amount={sum(owedToYou)} count={owedToYou.length} tone="moneyIn" masked={masked} />
              <StatTile label={strings.peopleScreen.youOwe} amount={sum(youOwe)} count={youOwe.length} tone="ink" masked={masked} />
            </View>
            <SegmentedControl<Filter>
              options={[
                { value: 'all', label: strings.peopleScreen.all },
                { value: 'owe', label: strings.peopleScreen.oweYou },
                { value: 'owed', label: strings.peopleScreen.youOwe },
              ]}
              value={filter}
              onChange={setFilter}
            />
            <View
              style={{
                backgroundColor: t.colors.surfaceRaised,
                borderRadius: t.radius.xl,
                paddingVertical: t.size.dayCardPaddingV,
                overflow: 'hidden',
              }}>
              {loading ? (
                <SkeletonRow />
              ) : shown.length === 0 ? (
                <Text variant="bodyRead" color="inkMuted" align="center" style={{ padding: t.spacing.xl }}>
                  {strings.peopleScreen.filterEmpty}
                </Text>
              ) : (
                shown.map((p, i) => (
                  <View key={p.person.id}>
                    {i > 0 ? <Divider /> : null}
                    <PersonRow summary={p} masked={masked} onPress={() => router.push(`/person/${p.person.id}`)} />
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      <Sheet ref={sheetRef} index={-1} keyboard onClose={() => setAdding(false)}>
        {adding ? (
          <TextFieldSheetBody
            title={strings.peopleScreen.addTitle}
            initial=""
            placeholder={strings.peopleScreen.namePlaceholder}
            onClose={() => sheetRef.current?.close()}
            onSave={(name) => {
              sheetRef.current?.close();
              // Straight to their page, where You gave / You got are.
              if (name.trim()) router.push(`/person/${addPerson(name)}`);
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

function StatTile({ label, amount, count, tone, masked }: { label: string; amount: number; count: number; tone: 'moneyIn' | 'ink'; masked: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.flex,
        {
          backgroundColor: t.colors.surfaceRaised,
          borderRadius: t.radius.lg,
          padding: t.spacing.md,
          gap: t.size.gap.hair,
          minHeight: t.size.stat.minHeight,
          justifyContent: 'center',
        },
      ]}>
      <Text variant="meta" color="inkMuted">
        {label}
      </Text>
      <Money paisa={amount} size="card" tone={amount > 0 ? tone : 'ink'} masked={masked} />
      <Text variant="metaSm" color="inkSubtle">
        {strings.peopleScreen.peopleCount(count)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
});
