import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as strings } from '@/i18n/en';
import { springs, Text, useTheme } from '@/ui';

/** "Sorted 4 payments · Undo". Rises from the bottom edge and drops back the same way. */
export function UndoBar({ message, onUndo, lift = 0 }: { message: string | null; onUndo: () => void; /** Extra room below it, for the tab bar. */ lift?: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const visible = message !== null;
  // Keeps its words while it leaves.
  const [shown, setShown] = useState(message);
  if (message !== null && message !== shown) setShown(message);

  const progress = useSharedValue(0);
  useEffect(() => {
    const to = visible ? 1 : 0;
    progress.set(reduceMotion ? to : withSpring(to, visible ? springs.fluid : springs.settle));
  }, [progress, reduceMotion, visible]);

  const bottom = insets.bottom + t.spacing.md + lift;
  const travel = t.size.touch + bottom;
  const motion = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.get() * 2)),
    transform: [{ translateY: (1 - progress.get()) * travel }],
  }));

  return (
    <Animated.View
      collapsable={false}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      accessibilityLiveRegion="polite"
      style={[
        styles.bar,
        {
          bottom,
          left: t.spacing.md,
          right: t.spacing.md,
          backgroundColor: t.colors.ink,
          borderRadius: t.radius.full,
          paddingLeft: t.spacing.lg,
          paddingRight: t.spacing.xs,
          minHeight: t.size.touch,
          gap: t.spacing.sm,
        },
        t.shadow.shadowFloat,
        motion,
      ]}>
      <Text variant="body" color="surfaceRaised" numberOfLines={1} style={styles.flex}>
        {shown ?? ''}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.review.undo}
        onPress={onUndo}
        style={[styles.undo, { minHeight: t.size.touch, paddingHorizontal: t.spacing.md, borderRadius: t.radius.full }]}>
        <Text variant="label" color="surfaceRaised">
          {strings.review.undo}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  undo: { alignItems: 'center', justifyContent: 'center' },
});
