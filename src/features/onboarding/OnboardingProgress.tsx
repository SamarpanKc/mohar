import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { t as strings } from '@/i18n/en';
import { springs, Text, useTheme } from '@/ui';

/** First-run steps after Welcome: SMS intro, banks found (import), balances. */
export const ONBOARDING_STEPS = 3;

/** "Step 2 of 5" with a bar per step, so first run never feels endless. */
/** `onDark` for pages on the grainy gradient (Welcome's look), dark in both themes. */
export function OnboardingProgress({ step, onDark = false }: { step: number; onDark?: boolean }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  // This step's bar fills from the left as the screen opens; earlier steps are already full.
  const fill = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    fill.value = reduceMotion ? 1 : withSpring(1, springs.settle);
  }, [fill, reduceMotion]);
  const filling = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return (
    <View
      style={{ gap: t.spacing.xs }}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: ONBOARDING_STEPS, now: step }}
      accessibilityLabel={strings.onboarding.progress(step, ONBOARDING_STEPS)}>
      <View style={[styles.row, { gap: t.spacing.xxs }]}>
        {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
          <View
            key={i}
            style={[styles.segment, {
              height: t.size.gap.hair * 2,
              borderRadius: t.radius.full,
              backgroundColor: i < step - 1 ? (onDark ? t.colors.spark : t.colors.brand) : onDark ? t.colors.scrimLight : t.colors.surfaceSunken,
            }]}>
            {i === step - 1 ? (
              <Animated.View style={[StyleSheet.absoluteFill, styles.fill, { borderRadius: t.radius.full, backgroundColor: onDark ? t.colors.spark : t.colors.brand }, filling]} />
            ) : null}
          </View>
        ))}
      </View>
      <Text variant="micro" color={onDark ? 'mist' : 'inkSubtle'}>{strings.onboarding.progress(step, ONBOARDING_STEPS)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { flex: 1, overflow: 'hidden' },
  fill: { transformOrigin: 'left' },
});
