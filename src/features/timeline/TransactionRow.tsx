import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t as strings } from '@/i18n/en';
import { formatAccount } from '@/lib/accounts';
import { moneyA11yLabel } from '@/lib/money';
import { Avatar, Money, Text, toIconName, useTheme } from '@/ui';

import { clearHighlight } from './highlight';
import type { TimelineRow } from './queries';

export type TransactionRowProps = {
  row: TimelineRow;
  masked: boolean;
  highlighted?: boolean;
  onPress?: () => void;
};

function accountLabel(row: TimelineRow): string | null {
  if (!row.accountName || !row.accountKind) return null;
  return formatAccount({ name: row.accountName, kind: row.accountKind, last4: row.accountLast4 });
}

/** Spec §5 Transaction row. */
export function TransactionRow({ row, masked, highlighted = false, onPress }: TransactionRowProps) {
  const t = useTheme();
  const account = accountLabel(row);
  const party = row.partyName ?? row.categoryName ?? account ?? '';
  const meta = [row.categoryName, account].filter(Boolean).join(' · ');
  const direction = row.direction === 'in' ? 'in' : 'out';

  // Just-saved rows start brandSoft and fade to transparent over 1.2 s.
  const glow = useSharedValue(highlighted ? 1 : 0);
  useEffect(() => {
    if (!highlighted) return;
    glow.value = 1;
    glow.value = withTiming(0, { duration: t.motion.highlight, easing: Easing.in(Easing.quad) }, (done) => {
      if (done) scheduleOnRN(clearHighlight, row.id);
    });
  }, [highlighted, glow, row.id, t.motion.highlight]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  const a11y = [
    party,
    row.needsReview ? strings.review.rowTag : row.categoryName,
    account,
    masked ? strings.a11y.amountHidden : moneyA11yLabel(row.amount, direction),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: t.size.rowMinHeight,
          paddingVertical: t.size.row.paddingV,
          paddingHorizontal: t.size.row.paddingH,
          gap: t.spacing.smd,
        },
        pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
      ]}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.brandSoft }, glowStyle]}
      />
      {row.partyKind === 'person' ? (
        <Avatar kind="person" name={party} hue={row.partyHue ?? 'sky'} />
      ) : (
        <Avatar
          kind="merchant"
          name={party}
          icon={toIconName(row.categoryIcon)}
        />
      )}

      <View style={[styles.middle, { gap: t.size.gap.tight }]}>
        <Text variant="body" numberOfLines={1}>
          {party}
        </Text>
        {row.needsReview ? (
          <View style={[styles.inline, { gap: t.size.gap.dot }]}>
            <View
              style={{
                width: t.size.dot,
                height: t.size.dot,
                borderRadius: t.radius.full,
                backgroundColor: t.colors.attention,
              }}
            />
            <Text variant="meta" color="inkMuted" numberOfLines={1} style={styles.shrink}>
              <Text variant="chip" color="attention">
                {strings.review.rowTag}
              </Text>
              {account ? ` · ${account}` : ''}
            </Text>
          </View>
        ) : meta ? (
          <Text variant="meta" color="inkMuted" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>

      <View style={[styles.end, { gap: t.size.gap.tight }]}>
        <Money paisa={row.amount} direction={direction} size="row" masked={masked} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  end: { alignItems: 'flex-end' },
});
