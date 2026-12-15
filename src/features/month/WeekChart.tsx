import { useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { dayKey, formatWeekdayShort } from '@/lib/calendar';
import { formatMoney, formatMoneyShort } from '@/lib/money';
import { Text, useTheme } from '@/ui';

import { labelLeft, type WeekDay } from './selectors';

const CHART_HEIGHT = 140;
const MIN_BAR = 8;
const BAR_RADIUS = 12;

/**
 * "This week": a bar per day. The selected day (today until you tap another) is in
 * brand with its total above; tapping a day shows its payments below the chart.
 */
export function WeekChart({
  days,
  masked,
  selectedKey,
  onSelect,
}: {
  days: readonly WeekDay[];
  masked: boolean;
  /** dayKey of the selected day. */
  selectedKey: string;
  onSelect: (date: Date) => void;
}) {
  const t = useTheme();
  // Money came in but nothing was spent: no bars to compare, so only the tap targets stay.
  const chartHeight = days.some((d) => d.spent > 0) ? CHART_HEIGHT : t.size.touch;
  const max = Math.max(1, ...days.map((d) => d.spent));
  const barHeight = (d: WeekDay) => (d.isFuture || d.spent === 0 ? MIN_BAR : Math.max(MIN_BAR, (d.spent / max) * chartHeight));
  const [chartWidth, setChartWidth] = useState(0);
  const [labelWidth, setLabelWidth] = useState(0);
  const index = days.findIndex((d) => dayKey(d.date) === selectedKey);
  const picked = index >= 0 ? days[index] : undefined;
  const gap = t.spacing.xs;
  // Large system fonts get the short form so the label stays one line.
  const label = masked ? '••' : picked ? (PixelRatio.getFontScale() > 1.15 ? formatMoneyShort(picked.spent) : formatMoney(picked.spent)) : '';

  return (
    <View
      style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.lg, gap: t.spacing.md }}>
      <Text variant="titleSection" accessibilityRole="header">
        {strings.monthScreen.thisWeek}
      </Text>
      <View
        onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}
        style={[styles.bars, { height: chartHeight + t.size.tag.height + t.spacing.xxs, gap }]}>
        {days.map((d) => {
          const height = barHeight(d);
          const selected = dayKey(d.date) === selectedKey;
          return (
            <Pressable
              key={d.date.toISOString()}
              style={[styles.column, { gap: t.spacing.xxs }]}
              disabled={d.isFuture}
              onPress={() => onSelect(d.date)}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: d.isFuture }}
              accessibilityHint={strings.monthScreen.dayHint}
              accessibilityLabel={`${formatWeekdayShort(d.date)}, ${masked ? strings.a11y.amountHidden : formatMoney(d.spent)}`}>
              <View
                style={{
                  alignSelf: 'stretch',
                  height,
                  borderRadius: BAR_RADIUS,
                  backgroundColor: selected ? t.colors.brand : t.colors.surfaceSunken,
                }}
              />
            </Pressable>
          );
        })}
        {/* Floats above the chart, so it may be wider than one day's column. */}
        {picked && picked.spent > 0 ? (
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            onLayout={(e) => setLabelWidth(e.nativeEvent.layout.width)}
            style={{
              position: 'absolute',
              top: chartHeight - barHeight(picked),
              left: labelLeft(index, chartWidth, gap, labelWidth),
              opacity: chartWidth > 0 && labelWidth > 0 ? 1 : 0,
              backgroundColor: t.colors.ink,
              borderRadius: t.radius.sm,
              paddingHorizontal: t.spacing.xs,
              minHeight: t.size.tag.height,
              justifyContent: 'center',
            }}>
            <Text variant="caption" color="surfaceRaised" numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {label}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.labels, { gap: t.spacing.xs }]}>
        {days.map((d) => (
          <Text
            key={d.date.toISOString()}
            variant="micro"
            color={dayKey(d.date) === selectedKey || d.isToday ? 'ink' : 'inkSubtle'}
            align="center"
            style={styles.label}
            maxFontSizeMultiplier={1.3}>
            {formatWeekdayShort(d.date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  // The whole column height is the touch target, not just the bar.
  column: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
  labels: { flexDirection: 'row' },
  label: { flex: 1 },
});
