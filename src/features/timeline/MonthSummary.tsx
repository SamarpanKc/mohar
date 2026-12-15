import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t as strings } from '@/i18n/en';
import { formatShortDate } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { Icon, IconButton, Money, Text, useTheme } from '@/ui';

import { DayLine } from './DayLine';
import type { MonthPace } from './pace';
import type { MonthSummaryData } from './selectors';
import { TapGlow, type TapGlowRef } from './TapGlow';

const SWIPE_THRESHOLD = 48;

/** What the big amount shows; each tap moves to the next. */
type CardView = 'spent' | 'average' | 'change';

export type MonthSummaryProps = MonthSummaryData & {
  /** Heading inside the card: "Spent so far" for the current month, "Spent in Kartik" for older months. */
  heading?: string;
  /** Sum of every account balance, or null when balances have not been set or would be negative. */
  available: number | null;
  masked: boolean;
  /** Day by day, average and change, for tapping and sliding. */
  pace: MonthPace;
  /** Still running: compares with the same point last month, not all of it. */
  isCurrentMonth: boolean;
  previousMonthName: string;
  onToggleMasked: () => void;
  onSetBalances?: () => void;
  onPreviousMonth?: () => void;
  onNextMonth?: () => void;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
};

/** Spec §5 Month summary card: the brand gradient, one of only two places it appears. */
export function MonthSummary({
  heading = strings.summary.spentSoFar,
  spent,
  received,
  hasActivity,
  available,
  masked,
  pace,
  isCurrentMonth,
  previousMonthName,
  onToggleMasked,
  onSetBalances,
  onPreviousMonth,
  onNextMonth,
  canGoPrevious = false,
  canGoNext = false,
}: MonthSummaryProps) {
  const t = useTheme();
  const s = t.size.summary;
  const metaLineHeight = { lineHeight: t.type.metaStrong.lineHeight };
  const needsBalances = available === null;
  const reduceMotion = useReducedMotion();
  const tx = useSharedValue(0);

  const stepMonth = useCallback(
    (delta: -1 | 1) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (delta === -1) onPreviousMonth?.();
      else onNextMonth?.();
    },
    [onPreviousMonth, onNextMonth],
  );

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(Boolean(onPreviousMonth || onNextMonth))
        .activeOffsetX([-20, 20])
        .failOffsetY([-15, 15])
        .onUpdate((e) => {
          if (reduceMotion) return;
          const allowed = (e.translationX > 0 && canGoPrevious) || (e.translationX < 0 && canGoNext);
          const damp = allowed ? 0.35 : 0.12;
          tx.value = Math.max(-28, Math.min(28, e.translationX * damp));
        })
        .onEnd((e) => {
          if (e.translationX > SWIPE_THRESHOLD && canGoPrevious) {
            scheduleOnRN(stepMonth, -1);
          } else if (e.translationX < -SWIPE_THRESHOLD && canGoNext) {
            scheduleOnRN(stepMonth, 1);
          }
          tx.value = reduceMotion ? 0 : withTiming(0, { duration: t.motion.fast, easing: Easing.out(Easing.quad) });
        })
        .onFinalize(() => {
          tx.value = reduceMotion ? 0 : withTiming(0, { duration: t.motion.fast, easing: Easing.out(Easing.quad) });
        }),
    [canGoPrevious, canGoNext, onPreviousMonth, onNextMonth, reduceMotion, stepMonth, t.motion.fast, tx],
  );

  // Tap: a glow where you touched, and the next way to read the month.
  const card = useRef<ComponentRef<typeof Pressable>>(null);
  const glow = useRef<TapGlowRef>(null);
  const [view, setView] = useState<CardView>('spent');
  const [picked, setPicked] = useState<number | null>(null);
  const views: CardView[] = pace.change === null ? ['spent', 'average'] : ['spent', 'average', 'change'];
  const canSwitch = spent > 0;
  const shown = canSwitch && views.includes(view) ? view : 'spent';
  const onTap = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    card.current?.measure((_x, _y, _w, _h, left, top) => glow.current?.glow(pageX - left, pageY - top));
    if (!canSwitch) return;
    void Haptics.selectionAsync();
    setPicked(null);
    setView(views[(views.indexOf(shown) + 1) % views.length]);
  };

  const day = picked !== null && !masked ? pace.days[picked] : undefined;
  const change = pace.change ?? 0;
  const copy = strings.summary;
  const title = day ? copy.spentOn(formatShortDate(day.date))
    : shown === 'average' ? copy.average
    : shown === 'change' ? (masked ? copy.compared(previousMonthName) : copy.change(change, previousMonthName, isCurrentMonth))
    : heading;
  const amount = day ? day.spent : shown === 'average' ? pace.average : shown === 'change' ? Math.abs(change) : spent;

  const swipeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));

  return (
    <GestureDetector gesture={swipe}>
      <Animated.View style={swipeStyle}>
        {/* Not one accessible element: TalkBack reaches the amount, the line and the buttons on their own. */}
        <Pressable ref={card} accessible={false} onPress={onTap}>
          <LinearGradient
            colors={t.gradient.colors}
            start={t.gradient.start}
            end={t.gradient.end}
            style={[
              styles.card,
              {
                borderRadius: t.radius.xl,
                paddingTop: s.paddingTop,
                paddingHorizontal: t.spacing.lg,
                paddingBottom: s.paddingBottom,
                gap: s.gap,
              },
            ]}>
            <TapGlow ref={glow} />
            <View style={[styles.between, styles.noWrap, { minHeight: s.rowMinHeight, gap: t.spacing.xs }]}>
              <View style={[styles.row, styles.title, { gap: t.spacing.xxs }]}>
                <Text variant="chip" color="mist" style={[metaLineHeight, styles.shrink]}>
                  {title}
                </Text>
                {canSwitch && !day ? <Icon name="ChevronsUpDown" size={16} color="mist" /> : null}
              </View>
              <IconButton
                icon={masked ? 'EyeOff' : 'Eye'}
                variant="glass"
                size="sm"
                accessibilityLabel={masked ? strings.a11y.showAmounts : strings.a11y.hideAmounts}
                onPress={onToggleMasked}
              />
            </View>

            <Pressable
              onPress={onTap}
              accessibilityRole={canSwitch ? 'button' : 'text'}
              accessibilityLabel={`${title}, ${masked ? strings.a11y.amountHidden : formatMoney(amount)}`}
              accessibilityHint={canSwitch ? copy.tapHint : undefined}>
              <Money paisa={amount} size="hero" tone="mist" masked={masked} />
            </Pressable>

            {/* Hidden with the amounts: the shape alone would give the big days away. */}
            {canSwitch && !masked ? <DayLine pace={pace} picked={picked} onPick={setPicked} /> : null}

            {!hasActivity && !masked ? (
              <Text variant="metaStrong" color="mist" style={{ marginTop: t.spacing.xs }}>
                {strings.summary.noPayments}
              </Text>
            ) : (
              <View style={{ marginTop: t.spacing.xs, gap: t.spacing.xs }}>
                <View style={[styles.between, { gap: t.spacing.xs }]}>
                  <View style={[styles.row, { gap: t.spacing.xs }]}>
                    <Icon name="ArrowDownLeft" size={16} color="mist" />
                    <Text variant="metaStrong" color="mist">
                      <Money paisa={received} direction="in" size="sm" tone="spark" masked={masked} />
                      {strings.summary.in}
                    </Text>
                  </View>
                  {!needsBalances || masked ? (
                    <View style={[styles.row, { gap: t.spacing.xxs }]}>
                      <Text variant="metaStrong" color="mist">
                        <Money paisa={available ?? 0} size="sm" direction="out" tone="mist" masked={masked} />
                        {strings.summary.available}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {needsBalances && !masked ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={strings.summary.setBalances}
                    onPress={onSetBalances}
                    hitSlop={t.spacing.sm}
                    style={({ pressed }) => [
                      styles.balanceLink,
                      {
                        minHeight: t.size.chip,
                        borderTopWidth: t.size.hairline,
                        borderTopColor: t.colors.scrimLight,
                        paddingTop: t.spacing.sm,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}>
                    <Text variant="metaStrong" color="mist">
                      {strings.summary.setBalances}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
  noWrap: { flexWrap: 'nowrap' },
  title: { flex: 1 },
  shrink: { flexShrink: 1 },
  balanceLink: { justifyContent: 'center' },
});
