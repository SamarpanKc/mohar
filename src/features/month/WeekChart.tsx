import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { formatWeekdayShort } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { Text, useTheme } from '@/ui';

import type { WeekDay } from './selectors';

const CHART_HEIGHT = 140;
const MIN_BAR = 8;
const BAR_RADIUS = 12;

/** "This week": a bar per day, today in brand with its total above. */
export function WeekChart({ days, masked }: { days: readonly WeekDay[]; masked: boolean }) {
  const t = useTheme();
  const max = Math.max(1, ...days.map((d) => d.spent));

  return (
    <View
      style={[
        { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.lg, gap: t.spacing.md },
        t.shadow.shadowSm,
      ]}>
      <Text variant="titleSection" accessibilityRole="header">
        {strings.monthScreen.thisWeek}
      </Text>
      <View style={[styles.bars, { height: CHART_HEIGHT + t.size.tag.height + t.spacing.xxs, gap: t.spacing.xs }]}>
        {days.map((d) => {
          const height = d.isFuture || d.spent === 0 ? MIN_BAR : Math.max(MIN_BAR, (d.spent / max) * CHART_HEIGHT);
          return (
            <View
              key={d.date.toISOString()}
              style={[styles.column, { gap: t.spacing.xxs }]}
              accessible
              accessibilityLabel={`${formatWeekdayShort(d.date)}, ${masked ? strings.a11y.amountHidden : formatMoney(d.spent)}`}>
              {d.isToday && d.spent > 0 ? (
                <View
                  style={{
                    backgroundColor: t.colors.ink,
                    borderRadius: t.radius.sm,
                    paddingHorizontal: t.spacing.xs,
                    minHeight: t.size.tag.height,
                    justifyContent: 'center',
                  }}>
                  <Text variant="caption" color="surfaceRaised" numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {masked ? '••' : formatMoney(d.spent)}
                  </Text>
                </View>
              ) : null}
              <View
                style={{
                  alignSelf: 'stretch',
                  height,
                  borderRadius: BAR_RADIUS,
                  backgroundColor: d.isToday ? t.colors.brand : t.colors.surfaceSunken,
                }}
              />
            </View>
          );
        })}
      </View>
      <View style={[styles.labels, { gap: t.spacing.xs }]}>
        {days.map((d) => (
          <Text
            key={d.date.toISOString()}
            variant="micro"
            color={d.isToday ? 'ink' : 'inkSubtle'}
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
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  labels: { flexDirection: 'row' },
  label: { flex: 1 },
});
