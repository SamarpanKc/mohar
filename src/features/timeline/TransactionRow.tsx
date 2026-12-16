import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t as strings } from '@/i18n/en';
import { shortAccountName } from '@/lib/accounts';
import { formatTime, formatWhen } from '@/lib/calendar';
import { moneyA11yLabel } from '@/lib/money';
import { Avatar, Money, Text, toIconName, useTheme } from '@/ui';

import { clearHighlight } from './highlight';
import type { TimelineRow } from './queries';
import { rowDisplay } from './selectors';

export type TransactionRowProps = {
  row: TimelineRow;
  masked: boolean;
  compact?: boolean;
  highlighted?: boolean;
  onPress?: () => void;
  /** Offers "Add a name" on a payment with no payee or category. */
  onAddName?: () => void;
  /** Show the day too, for lists without day headers. */
  showDate?: boolean;
};

/** Payment row with category icon/guess, time, payment method and short bank name. */
export function TransactionRow({ row, masked, compact = false, highlighted = false, onPress, onAddName, showDate = false }: TransactionRowProps) {
  const t = useTheme();
  const shortAccount = row.accountName ? shortAccountName(row.accountName) : null;
  const when = new Date(row.occurredAt);
  const time = Number.isFinite(when.getTime()) ? (showDate ? formatWhen(when) : formatTime(when)) : null;
  // With the date on it, the second line has no room for the bank too, so the title keeps it.
  const labels = showDate ? { ...strings.row, unnamed: undefined } : strings.row;
  const { title: party, meta, categoryTag, icon } = rowDisplay(row, shortAccount, labels, time);
  const direction = row.direction === 'in' ? 'in' : 'out';
  const canAddName = Boolean(onAddName) && !row.partyName && !row.categoryName && !row.unsorted && row.direction !== 'transfer';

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
    categoryTag,
    meta,
    masked ? strings.a11y.amountHidden : moneyA11yLabel(row.amount, direction),
  ]
    .filter(Boolean)
    .join(', ');

  const avatarSize = compact ? t.size.plainRow.avatar : t.size.avatar;
  const rowRadius = compact ? t.radius.md : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityActions={canAddName ? [{ name: 'addName', label: strings.row.addName }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'addName') onAddName?.();
      }}
      onPress={onPress}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: compact ? t.size.plainRow.minHeight : t.size.rowMinHeight,
          paddingVertical: compact ? t.size.plainRow.paddingV : t.size.row.paddingV,
          paddingHorizontal: compact ? t.size.plainRow.paddingH : t.size.row.paddingH,
          gap: compact ? t.spacing.sm : t.spacing.smd,
          borderRadius: rowRadius,
        },
        pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
      ]}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.brandSoft, borderRadius: rowRadius }, glowStyle]}
      />
      {row.partyKind === 'person' ? (
        <Avatar kind="person" name={party} hue={row.partyHue ?? 'sky'} size={avatarSize} />
      ) : (
        <Avatar kind="merchant" name={party} icon={toIconName(icon)} size={avatarSize} />
      )}

      <View style={[styles.middle, { gap: t.size.gap.tight }]}>
        <Text variant="body" numberOfLines={1}>
          {party}
        </Text>
        {meta ? (
          <Text variant="meta" color="inkMuted" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>

      <View style={[styles.end, { gap: t.size.gap.tight }]}>
        <Money paisa={row.amount} direction={direction} size="row" masked={masked} />
        {categoryTag ? (
          <Text variant="metaSm" color="inkSubtle" numberOfLines={1}>
            {categoryTag}
          </Text>
        ) : canAddName ? (
          <Pressable onPress={onAddName} hitSlop={t.spacing.md}>
            <Text variant="metaSm" color="brandText" numberOfLines={1}>
              {strings.row.addName}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  middle: { flex: 1 },
  end: { alignItems: 'flex-end' },
});
