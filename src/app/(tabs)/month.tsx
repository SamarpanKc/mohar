import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryList } from '@/features/month/CategoryList';
import { MonthPicker } from '@/features/month/MonthPicker';
import { biggestChange, byCategory, weekSpending } from '@/features/month/selectors';
import { WeekChart } from '@/features/month/WeekChart';
import { useTimelineRows } from '@/features/timeline/queries';
import { monthSummary } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { useSettings } from '@/lib/settings';
import { EmptyState, Icon, Money, Nudge, PressableScale, Sheet, Text, toIconName, useTheme, type SheetRef } from '@/ui';

/** Screen 19 This month. */
export default function MonthScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const { rows, loading } = useTimelineRows();
  const [offset, setOffset] = useState(0);
  const sheetRef = useRef<SheetRef>(null);
  const [picking, setPicking] = useState(false);

  const now = new Date();
  const range = monthRange(now, offset);
  const previous = monthRange(now, offset - 1);
  const summary = monthSummary(rows, range);
  const categories = byCategory(rows, range, previous);
  const insight = biggestChange(rows, categories, range);
  const masked = loading;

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
              t.shadow.shadowSm,
            ]}>
            <Text variant="labelStrong">{range.label}</Text>
            <Icon name="ChevronDown" size={18} color="inkSubtle" />
          </PressableScale>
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
          <Text variant="metaStrong" color="inkMuted">
            <Money paisa={summary.received} size="sm" direction="in" masked={masked} />
            {strings.monthScreen.inLeftOut}
          </Text>
        </View>

        {!summary.hasActivity && !loading ? (
          <EmptyState icon="ChartColumn" title={strings.month.emptyTitle} text={strings.month.emptyText} />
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
            {offset === 0 ? <WeekChart days={weekSpending(rows, now)} masked={masked} /> : null}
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
