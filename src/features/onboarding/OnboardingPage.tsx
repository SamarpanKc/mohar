import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrainyGradient } from '@/features/onboarding/GrainyGradient';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { useTheme } from '@/ui';
import { spacing } from '@/ui/theme';

/**
 * A first-run page in Welcome's look: the dark grainy gradient in both themes, where
 * you are, the content, and the actions at the bottom. Scrolls at large text sizes.
 */
export function OnboardingPage({ step, children, footer }: {
  /** Left out outside first run (signing in from Profile, SMS history). */
  step?: number;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: t.colors.deep, paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <GrainyGradient />
      {/* Padding on both platforms: an edge-to-edge Android window doesn't resize for the keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 22) }]}>
          {step ? <OnboardingProgress step={step} onDark /> : null}
          {children}
          <View style={styles.fill} />
          {footer}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.xl },
});
