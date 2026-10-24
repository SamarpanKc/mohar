import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { Icon, IconButton, Money, Text, useTheme } from '@/ui';

import type { MonthSummaryData } from './selectors';

export type MonthSummaryProps = MonthSummaryData & {
  /** BS month name: "Kartik" */
  monthName: string;
  /** Sum of every account balance, the same total as the Accounts tab. */
  available: number;
  masked: boolean;
  onToggleMasked: () => void;
};

/** Spec §5 Month summary card: the brand gradient, one of only two places it appears. */
export function MonthSummary({ spent, received, hasActivity, monthName, available, masked, onToggleMasked }: MonthSummaryProps) {
  const t = useTheme();
  const s = t.size.summary;
  // How much of the money you had this month is gone: spent of (spent + what is left).
  const fill = available > 0 ? Math.min(1, spent / (spent + available)) : spent > 0 ? 1 : 0;
  const over = available < 0;
  const difference = Math.abs(available);
  const metaLineHeight = { lineHeight: t.type.metaStrong.lineHeight };

  return (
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
      <View style={[styles.between, { minHeight: s.rowMinHeight }]}>
        <Text variant="chip" color="mist" style={metaLineHeight}>
          {strings.summary.spentIn(monthName)}
        </Text>
        <IconButton
          icon={masked ? 'EyeOff' : 'Eye'}
          variant="glass"
          size="sm"
          accessibilityLabel={masked ? strings.a11y.showAmounts : strings.a11y.hideAmounts}
          onPress={onToggleMasked}
        />
      </View>

      <Money paisa={spent} size="hero" tone="mist" masked={masked} />

      <View
        style={{
          height: t.size.bar,
          borderRadius: t.radius.full,
          backgroundColor: t.colors.scrimLight,
          marginTop: s.barMarginTop,
          marginBottom: s.barMarginBottom,
          overflow: 'hidden',
        }}>
        {!masked && fill > 0 ? (
          <View
            style={{ width: `${fill * 100}%`, height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.spark }}
          />
        ) : null}
      </View>

      {!hasActivity && !masked ? (
        <Text variant="metaStrong" color="mist">
          {strings.summary.noPayments}
        </Text>
      ) : (
        <View style={[styles.between, { gap: t.spacing.xs }]}>
          <View style={[styles.row, { gap: t.spacing.xs }]}>
            <Icon name="ArrowDownLeft" size={16} color="mist" />
            <Text variant="metaStrong" color="mist">
              <Money paisa={received} direction="in" size="sm" tone="spark" masked={masked} />
              {strings.summary.in}
            </Text>
          </View>
          <View style={[styles.row, { gap: t.spacing.xxs }]}>
            {over && !masked ? <Icon name="TriangleAlert" size={16} color="spark" /> : null}
            <Text variant="metaStrong" color={over && !masked ? 'spark' : 'mist'}>
              <Money paisa={difference} size="sm" direction={over ? 'reduce' : 'out'} tone={over && !masked ? 'spark' : 'mist'} masked={masked} />
              {strings.summary.available}
            </Text>
          </View>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
