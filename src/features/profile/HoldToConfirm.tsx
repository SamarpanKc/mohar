import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { holdHaptic, tickHaptic } from '@/lib/haptics';
import { Text, useTheme } from '@/ui';

const HOLD_MS = 1600;

/**
 * A danger button you hold until it fills: for things that can't be undone.
 * Letting go early drains it back. Screen readers activate it with a double tap.
 */
export function HoldToConfirm({ label, holdingLabel, disabled = false, onConfirm }: {
  label: string;
  holdingLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const t = useTheme();
  const progress = useSharedValue(0);
  const [holding, setHolding] = useState(false);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));

  const done = () => {
    setHolding(false);
    holdHaptic();
    onConfirm();
  };
  const start = () => {
    if (disabled) return;
    tickHaptic();
    setHolding(true);
    progress.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (finished) => {
      if (finished) runOnJS(done)();
    });
  };
  const stop = () => {
    if (progress.value >= 1) return;
    cancelAnimation(progress);
    setHolding(false);
    progress.value = withTiming(0, { duration: t.motion.slow });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={holdingLabel}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate' && !disabled) onConfirm(); }}
      disabled={disabled}
      onPressIn={start}
      onPressOut={stop}
      style={[styles.base, {
        minHeight: t.size.button.lg, borderRadius: t.radius.full, backgroundColor: t.colors.dangerSoft,
        opacity: disabled ? t.motion.disabledOpacity : 1,
      }]}>
      <Animated.View style={[styles.fill, { height: t.size.gap.hair * 2, backgroundColor: t.colors.danger }, fill]} />
      <View style={{ paddingHorizontal: t.size.buttonPadding.lg }}>
        <Text variant="labelLg" color="danger" numberOfLines={1}>
          {holding ? holdingLabel : label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  // A bar along the bottom that fills while held; the label stays readable above it.
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, transformOrigin: 'left' },
});
