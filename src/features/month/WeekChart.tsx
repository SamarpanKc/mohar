import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { t as strings } from '@/i18n/en';
import { dayKey, formatWeekdayShort } from '@/lib/calendar';
import { formatMoney, formatMoneyShort } from '@/lib/money';
import { springs, Text, useTheme } from '@/ui';

import { labelLeft, type WeekDay } from './selectors';

const CHART_HEIGHT = 140;
const MIN_BAR = 8;
const BAR_RADIUS = 12;

/**
 * "This week": a bar per day. The selected day (today until you tap another) is in
 * brand with its total above; tapping a day shows its payments below the chart.
 * Bars grow from the baseline, and the total glides to the day you pick.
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

  const showLabel = picked !== undefined && picked.spent > 0;
  const measured = chartWidth > 0 && labelWidth > 0;
  const labelX = labelLeft(index, chartWidth, gap, labelWidth);
  const labelY = picked ? chartHeight - barHeight(picked) : chartHeight - MIN_BAR;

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
              <Bar height={height} selected={selected} />
            </Pressable>
          );
        })}
        {/* Floats above the chart, so it may be wider than one day's column. */}
        {showLabel ? (
          <GlidingLabel x={labelX} y={labelY} from={chartHeight - MIN_BAR} ready={measured} onWidth={setLabelWidth}>
            <Text variant="caption" color="surfaceRaised" numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {label}
            </Text>
          </GlidingLabel>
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

/** One day: grows from the baseline to its height, and fades to brand when picked. */
function Bar({ height, selected }: { height: number; selected: boolean }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const grown = useSharedValue(reduceMotion ? height : MIN_BAR);
  const lit = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    grown.set(reduceMotion ? height : withSpring(height, springs.fluid));
  }, [grown, height, reduceMotion]);
  useEffect(() => {
    const to = selected ? 1 : 0;
    lit.set(reduceMotion ? to : withSpring(to, springs.settle));
  }, [lit, reduceMotion, selected]);
  const { surfaceSunken, brand } = t.colors;
  const bar = useAnimatedStyle(() => ({
    height: Math.max(MIN_BAR, grown.get()),
    backgroundColor: interpolateColor(lit.get(), [0, 1], [surfaceSunken, brand]),
  }));
  return <Animated.View style={[styles.bar, bar]} />;
}

/** The picked day's total. It rides up with the bar the first time, then glides between days. */
function GlidingLabel({ x, y, from, ready, onWidth, children }: {
  x: number;
  y: number;
  /** Where it starts from before the bars have grown. */
  from: number;
  /** The chart and this label have been measured, so `x` is right. */
  ready: boolean;
  onWidth: (width: number) => void;
  children: ReactNode;
}) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const left = useSharedValue(x);
  const top = useSharedValue(reduceMotion ? y : from);
  const placed = useRef(false);
  useEffect(() => {
    if (!ready) return;
    left.set(reduceMotion || !placed.current ? x : withSpring(x, springs.settle));
    placed.current = true;
  }, [left, ready, reduceMotion, x]);
  useEffect(() => {
    top.set(reduceMotion ? y : withSpring(y, springs.fluid));
  }, [reduceMotion, top, y]);
  const glide = useAnimatedStyle(() => ({ transform: [{ translateX: left.get() }, { translateY: top.get() }] }));
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => onWidth(e.nativeEvent.layout.width)}
      style={[
        styles.total,
        {
          opacity: ready ? 1 : 0,
          backgroundColor: t.colors.ink,
          borderRadius: t.radius.sm,
          paddingHorizontal: t.spacing.xs,
          minHeight: t.size.tag.height,
        },
        glide,
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { alignSelf: 'stretch', borderRadius: BAR_RADIUS },
  total: { position: 'absolute', top: 0, left: 0, justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  // The whole column height is the touch target, not just the bar.
  column: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
  labels: { flexDirection: 'row' },
  label: { flex: 1 },
});
