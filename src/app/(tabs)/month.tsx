import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryList } from '@/features/month/CategoryList';
import { MonthPicker } from '@/features/month/MonthPicker';
import { biggestChange, byCategory, dayPayments, hasPayments, weekSpending } from '@/features/month/selectors';
import { WeekChart } from '@/features/month/WeekChart';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { DayCard } from '@/features/timeline/DayCard';
import { useTimelineRows } from '@/features/timeline/queries';
import { monthSummary } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { dayKey, formatDayHeader, monthRange } from '@/lib/calendar';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { formatMoney } from '@/lib/money';
import { useSettings } from '@/lib/settings';
import { useNow } from '@/lib/useNow';
import { Button, EmptyState, Icon, Money, Nudge, PressableScale, Sheet, Text, toIconName, useTheme, type SheetRef } from '@/ui';

const DAY_PREVIEW = 3;

/** Screen 19 This month. */
export default function MonthScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const { rows, loading } = useTimelineRows();
  const [offset, setOffset] = useState(0);
  const sheetRef = useRef<SheetRef>(null);
  const [picking, setPicking] = useState(false);

  const now = useNow();
  const range = monthRange(now, offset);
  const previous = monthRange(now, offset - 1);
  const summary = monthSummary(rows, range);
  const categories = byCategory(rows, range, previous);
  const insight = biggestChange(rows, categories, range);
  const hidden = useAmountsHidden();
  const masked = hidden || loading;
  // The day picked on the week chart; today until you tap another.
  const [pickedDay, setPickedDay] = useState<Date | null>(null);
  const day = pickedDay ?? now;
  const dayList = dayPayments(rows, day);
  const week = weekSpending(rows, now);
  const weekEmpty = !loading && !hasPayments(rows, week);
  // Both figures are the same unless transfers, lending or card bills were left out of Spent.
  const showMoneyOut = summary.moneyOut !== summary.spent;
  // Three rows keep the month readable; "Show all" opens the rest of that day.
  const [allOfDay, setAllOfDay] = useState(false);
  const pickDay = (date: Date) => { setPickedDay(date); setAllOfDay(false); };
  const shownOfDay = allOfDay ? dayList.rows : dayList.rows.slice(0, DAY_PREVIEW);

  const openPicker = () => {
    setPicking(true);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <View style={{ paddingTop: insets.top + t.size.topBarOffset, paddingHorizontal: t.spacing.md }}>
        <View style={[styles.row, { minHeight: t.size.topBar }]}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.monthPicker(range.label)}
            onPress={openPicker}
            style={[
              styles.row,
              {
                height: t.size.pill,
                paddingLeft: t.size.monthPicker.paddingLeft,
                paddingRight: t.size.monthPicker.paddingRight,
                gap: t.spacing.xxs,
                borderRadius: t.radius.full,
                backgroundColor: t.colors.surfaceRaised,
              },
            ]}>
            <Text variant="labelStrong">{range.label}</Text>
            <Icon name="ChevronDown" size={18} color="inkSubtle" />
          </PressableScale>
          <View style={styles.flex} />
          {hidden ? <ShowAmounts /> : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.spacing.md,
          paddingTop: t.spacing.smd,
          paddingBottom: t.size.feedBottomPadding + insets.bottom,
          gap: t.spacing.smd,
        }}>
        <View style={{ gap: t.spacing.xxs, paddingHorizontal: t.spacing.xxs }}>
          <Text variant="eyebrow" color="inkSubtle">
            {offset === 0 ? strings.monthScreen.spentSoFar : strings.monthScreen.spent}
          </Text>
          <Money paisa={summary.spent} size="hero" masked={masked} />
          <Text variant="meta" color="inkMuted">
            {strings.monthScreen.leftOut}
          </Text>
        </View>
        {/* Spent is real spending; money out is everything debited, so the bank statement matches too. */}
        <View style={[styles.row, { gap: t.spacing.xs }]}>
          <View style={[styles.flex, { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xxs }]}>
            <Text variant="meta" color="inkMuted">{strings.monthScreen.moneyIn}</Text>
            <Money paisa={summary.received} size="sm" direction="in" masked={masked} />
          </View>
          {showMoneyOut ? (
            <View style={[styles.flex, { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xxs }]}>
              <Text variant="meta" color="inkMuted">{strings.monthScreen.moneyOut}</Text>
              <Money paisa={summary.moneyOut} size="sm" masked={masked} />
            </View>
          ) : null}
        </View>
        {showMoneyOut ? (
          <Text variant="micro" color="inkSubtle" style={{ paddingHorizontal: t.spacing.xxs }}>{strings.monthScreen.moneyOutNote}</Text>
        ) : null}

        {!summary.hasActivity && !loading ? (
          rows.length === 0 ? (
            <EmptyState icon="ChartColumn" title={strings.month.emptyTitle} text={strings.month.emptyText} />
          ) : offset === 0 ? (
            // The first days of a month, with earlier months to look at.
            <EmptyState
              icon="ChartColumn"
              title={strings.month.noneTitle(range.name)}
              text={strings.month.noneText}
              action={{ label: strings.month.see(previous.name), onPress: () => setOffset(-1) }}
            />
          ) : (
            <EmptyState icon="ChartColumn" title={strings.month.nonePast(range.name)} text={strings.month.nonePastText} />
          )
        ) : (
          <>
            {insight && !masked ? (
              <Nudge
                tone="brand"
                icon={toIconName(insight.category.icon) ?? 'ChartColumn'}
                title={strings.monthScreen.moreThan(
                  insight.category.name ?? strings.monthScreen.uncategorized,
                  formatMoney(insight.difference),
                  previous.name,
                )}
                text={
                  insight.topParty
                    ? strings.monthScreen.mostly(insight.topParty.name, insight.topParty.visits, formatMoney(insight.topParty.total))
                    : undefined
                }
              />
            ) : null}
            {offset === 0 && weekEmpty ? (
              <View style={[styles.row, { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.sm }]}>
                <Text variant="labelStrong" style={styles.flex} accessibilityRole="header">
                  {strings.monthScreen.thisWeek}
                </Text>
                <Text variant="meta" color="inkMuted">
                  {strings.monthScreen.weekEmpty}
                </Text>
              </View>
            ) : offset === 0 ? (
              <>
                <WeekChart days={week} masked={masked} selectedKey={dayKey(day)} onSelect={pickDay} />
                <View style={{ gap: t.spacing.xs }}>
                  <View style={[styles.row, { paddingHorizontal: t.spacing.xxs, gap: t.spacing.xs }]}>
                    <Text variant="labelStrong" style={styles.flex} accessibilityRole="header" accessibilityLiveRegion="polite">
                      {formatDayHeader(day, now)}
                    </Text>
                    {dayList.spent > 0 ? <Money paisa={dayList.spent} size="sm" tone="inkMuted" masked={masked} /> : null}
                  </View>
                  {dayList.rows.length > 0 ? (
                    <>
                      <DayCard rows={shownOfDay} masked={masked} />
                      {dayList.rows.length > DAY_PREVIEW && !allOfDay ? (
                        <Button variant="ghost" size="sm" label={strings.monthScreen.showAll(dayList.rows.length)} onPress={() => setAllOfDay(true)} />
                      ) : null}
                    </>
                  ) : (
                    <Text variant="bodyRead" color="inkMuted" style={{ paddingHorizontal: t.spacing.xxs }}>
                      {strings.monthScreen.dayEmpty}
                    </Text>
                  )}
                </View>
              </>
            ) : null}
            {categories.length > 0 ? (
              <CategoryList categories={categories} previousName={previous.name} masked={masked} />
            ) : null}
          </>
        )}
      </ScrollView>

      <Sheet ref={sheetRef} index={-1} scroll onClose={() => setPicking(false)}>
        {picking ? (
          <MonthPicker
            offset={offset}
            onClose={() => sheetRef.current?.close()}
            onPick={(o) => {
              setOffset(o);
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
