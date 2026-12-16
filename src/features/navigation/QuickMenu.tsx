import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { t as strings } from '@/i18n/en';
import { Icon, Text, useTheme, type ColorToken, type IconName } from '@/ui';

export type QuickAction = 'paid' | 'received' | 'paste';

const ACTIONS: readonly { id: QuickAction; label: string; icon: IconName; color: ColorToken }[] = [
  { id: 'paid', label: strings.tabs.quickActions.paid, icon: 'ArrowUpRight', color: 'ink' },
  { id: 'received', label: strings.tabs.quickActions.received, icon: 'ArrowDownLeft', color: 'moneyIn' },
  { id: 'paste', label: strings.tabs.quickActions.pasteSms, icon: 'ClipboardPaste', color: 'brandText' },
];

const ARROW = 14;
const RISE = 20;
const FROM_SCALE = 0.8;
const ROW_RISE = 10;
// Each row starts a little after the one below it, all inside the same short motion.
const ROW_DELAY = 0.14;

/**
 * Held-down Add: a tooltip that grows out of the button and sinks back into it.
 * `progress` runs 0 (shut) to 1 (open) and drives every part, so closing halfway is seamless.
 */
export function QuickMenu({ progress, open, bottom, anchorRightCenter, onPick, onClose }: {
  progress: SharedValue<number>;
  /** False while it is closing: still drawn, no longer tappable. */
  open: boolean;
  /** Distance from the screen's bottom to the arrow's tip. */
  bottom: number;
  /** Distance from the inner right edge to the Add button's horizontal center. */
  anchorRightCenter: number;
  onPick: (action: QuickAction) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const dim = useAnimatedStyle(() => ({ opacity: progress.value }));
  const tooltip = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.4], [0, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: (1 - progress.value) * RISE },
      { scale: FROM_SCALE + (1 - FROM_SCALE) * progress.value },
    ],
  }));
  const surface = { backgroundColor: t.colors.surfaceRaised, borderColor: t.colors.line };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'box-none' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, dim]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.close}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.overlay }]}
        />
      </Animated.View>
      <View style={[styles.wrap, { bottom, paddingHorizontal: t.spacing.md }]} pointerEvents="box-none">
        <Animated.View style={[styles.tooltip, { paddingBottom: ARROW / 2 }, tooltip]}>
          <View
            style={[
              styles.card,
              surface,
              { borderRadius: t.radius.xl, borderWidth: t.size.hairline, paddingVertical: t.spacing.xxs },
              t.shadow.shadowFloat,
            ]}>
            {ACTIONS.map((item, index) => (
              <Fragment key={item.id}>
                {index > 0 ? (
                  <View style={{ height: t.size.hairline, marginHorizontal: t.spacing.md, backgroundColor: t.colors.line }} />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={() => onPick(item.id)}
                  android_ripple={{ color: t.colors.surfaceSunken }}
                  style={({ pressed }) => [
                    styles.row,
                    { minHeight: t.size.touch, paddingHorizontal: t.spacing.lg },
                    pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
                  ]}>
                  <RisingRow progress={progress} delay={(ACTIONS.length - 1 - index) * ROW_DELAY} gap={t.spacing.sm}>
                    <Icon name={item.icon} size={20} color={item.color} />
                    <Text variant="body" color={item.id === 'received' ? 'moneyIn' : 'ink'}>
                      {item.label}
                    </Text>
                  </RisingRow>
                </Pressable>
              </Fragment>
            ))}
          </View>
          {/* Drawn over the card's edge, aligned directly above the right-side Add button's center. */}
          <View
            style={[
              styles.arrow,
              surface,
              {
                right: Math.max(t.radius.lg, anchorRightCenter - ARROW / 2),
                borderRightWidth: t.size.hairline,
                borderBottomWidth: t.size.hairline,
                borderBottomRightRadius: t.size.gap.tight,
              },
            ]}
          />
        </Animated.View>
      </View>
    </View>
  );
}

function RisingRow({ progress, delay, gap, children }: { progress: SharedValue<number>; delay: number; gap: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const p = interpolate(progress.value, [0.2 + delay, 0.7 + delay], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * ROW_RISE }] };
  });
  return <Animated.View style={[styles.row, { gap }, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'flex-end' },
  // Grows from the arrow's tip, right above the right-end Add button.
  tooltip: { transformOrigin: '85% 100%', alignItems: 'flex-end' },
  card: { minWidth: 210, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { position: 'absolute', bottom: 1, width: ARROW, height: ARROW, transform: [{ rotate: '45deg' }] },
});
