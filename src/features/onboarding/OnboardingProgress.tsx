import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { Text, useTheme } from '@/ui';

/** First-run steps after the intro: account, about you, SMS, import, balances. */
export const ONBOARDING_STEPS = 5;

/** "Step 2 of 5" with a bar per step, so first run never feels endless. */
export function OnboardingProgress({ step }: { step: number }) {
  const t = useTheme();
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
              backgroundColor: i < step ? t.colors.brand : t.colors.surfaceSunken,
            }]}
          />
        ))}
      </View>
      <Text variant="micro" color="inkSubtle">{strings.onboarding.progress(step, ONBOARDING_STEPS)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { flex: 1 },
});
