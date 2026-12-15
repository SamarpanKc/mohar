import * as Haptics from 'expo-haptics';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { t as strings } from '@/i18n/en';
import { formatShortDate } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/ui';

import { dayAt, type MonthPace } from './pace';

const STROKE = 2;
const DOT = 4;
const DOT_PICKED = 6;

/**
 * Spending per day across the month, on the gradient card. Slide a finger along it to
 * read any day; the card shows that day's amount while you hold it.
 */
export function DayLine({ pace, picked, onPick }: {
  pace: MonthPace;
  /** Index of the day being read, or null. */
  picked: number | null;
  onPick: (index: number | null) => void;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const last = useSharedValue(-1);
  const { days, totalDays } = pace;
  const shownDays = days.length;

  const pick = useCallback(
    (index: number) => {
      void Haptics.selectionAsync();
      onPick(index);
    },
    [onPick],
  );
  const clear = useCallback(() => onPick(null), [onPick]);

  const inner = Math.max(0, width - DOT_PICKED * 2);
  const slide = useMemo(
    () =>
      Gesture.Pan()
        // Starts sooner than the card's own swipe, so sliding here never changes the month.
        .activeOffsetX([-6, 6])
        .failOffsetY([-15, 15])
        .onUpdate((e) => {
          const index = dayAt(e.x - DOT_PICKED, inner, totalDays, shownDays);
          if (index === last.value) return;
          last.value = index;
          scheduleOnRN(pick, index);
        })
        .onFinalize(() => {
          if (last.value === -1) return;
          last.value = -1;
          scheduleOnRN(clear);
        }),
    [clear, inner, last, pick, shownDays, totalDays],
  );

  const height = t.size.touch;
  const max = Math.max(1, ...days.map((d) => d.spent));
  const x = (i: number) => DOT_PICKED + (totalDays > 1 ? (i / (totalDays - 1)) * inner : 0);
  const y = (spent: number) => height - DOT_PICKED - (spent / max) * (height - DOT_PICKED * 2);
  const at = Math.min(picked ?? shownDays - 1, shownDays - 1);
  const day = days[at];

  const step = (delta: -1 | 1) => pick(Math.max(0, Math.min(shownDays - 1, at + delta)));

  return (
    <GestureDetector gesture={slide}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={strings.summary.dayLine}
        accessibilityValue={{ text: `${formatShortDate(day.date)}, ${formatMoney(day.spent)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height }}>
        {width > 0 ? (
          <Svg width={width} height={height} pointerEvents="none">
            <Line x1={DOT_PICKED} x2={width - DOT_PICKED} y1={y(0)} y2={y(0)} stroke={t.colors.scrimLight} strokeWidth={t.size.hairline} />
            <Polyline
              points={days.map((d, i) => `${x(i)},${y(d.spent)}`).join(' ')}
              fill="none"
              stroke={t.colors.mist}
              strokeWidth={STROKE}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {picked !== null ? (
              <Line x1={x(at)} x2={x(at)} y1={0} y2={height} stroke={t.colors.scrimLight} strokeWidth={STROKE} />
            ) : null}
            <Circle cx={x(at)} cy={y(day.spent)} r={picked !== null ? DOT_PICKED : DOT} fill={t.colors.spark} />
          </Svg>
        ) : null}
      </View>
    </GestureDetector>
  );
}
