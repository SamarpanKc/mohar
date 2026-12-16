import { router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useReducedMotion, withDelay, withSpring, withTiming, type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrainyGradient } from '@/features/onboarding/GrainyGradient';
import { KEY_WORD_MS, RevealText, WORD_STAGGER } from '@/features/onboarding/RevealText';
import { t as strings } from '@/i18n/en';
import { tickHaptic } from '@/lib/haptics';
import { Button, Icon, springs, Text, useTheme, type IconName } from '@/ui';
import { motion, radius, size, spacing } from '@/ui/theme';

const s = strings.onboarding.welcome;
/** The question stays up long enough to read, then folds into the headline. */
const QUESTION_MS = 120 + s.question.length * WORD_STAGGER + KEY_WORD_MS + 2200;
const HEADLINE_WORDS_MS = s.headline.length * WORD_STAGGER;
/** Once per app run: coming back from sign-up shows the page as it was left. */
let played = false;

/** The question shrinks up and away as the headline arrives. */
const foldAway: EntryExitAnimationFunction = () => {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
    animations: {
      opacity: withTiming(0, { duration: motion.base }),
      transform: [{ translateY: withSpring(-90, springs.settle) }, { scale: withSpring(0.6, springs.settle) }],
    },
  };
};

function rise(delay: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 18 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: motion.slow })),
        transform: [{ translateY: withDelay(delay, withSpring(0, springs.fluid)) }],
      },
    };
  };
}

/**
 * The first page. One question lands the need, then folds into the promise:
 * where the money goes, without typing. Then how, in one line each. Dark grainy
 * gradient in both themes; no blur, so Android 10 looks the same.
 */
export default function WelcomeScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const animate = !reduceMotion && !played;
  const [phase, setPhase] = useState<'question' | 'banner'>(animate ? 'question' : 'banner');

  useEffect(() => {
    if (phase !== 'question') return;
    const id = setTimeout(() => setPhase('banner'), QUESTION_MS);
    return () => clearTimeout(id);
  }, [phase]);
  useEffect(() => {
    if (phase !== 'banner') return;
    played = true;
    if (!animate) return;
    const id = setTimeout(tickHaptic, HEADLINE_WORDS_MS + 300);
    return () => clearTimeout(id);
  }, [phase, animate]);

  const enter = (delay: number) => (animate ? rise(delay) : undefined);
  const flowAt = HEADLINE_WORDS_MS + 900;
  const buttonsAt = flowAt + (s.flow.length + 2) * 110 + 150;
  const ring = { width: 34, height: 34, borderRadius: radius.full };

  return (
    // The splash stays up until this page has drawn, so there is no white flash.
    <View onLayout={() => void SplashScreen.hideAsync()} style={[styles.screen, { paddingTop: insets.top + t.spacing.md }]}>
      <StatusBar style="light" />
      <GrainyGradient />

      {phase === 'question' ? (
        <Pressable accessibilityRole="button" accessibilityHint={s.skipHint} onPress={() => setPhase('banner')}
          style={[StyleSheet.absoluteFill, styles.center, { paddingHorizontal: t.spacing.xl }]}>
          <Animated.View exiting={foldAway}>
            <RevealText words={s.question} delay={120} style={styles.centerText} />
          </Animated.View>
        </Pressable>
      ) : (
        <>
          <View style={[styles.body, { paddingHorizontal: t.spacing.xl }]}>
            <Animated.View entering={enter(0)} style={styles.brandRow}>
              <View style={[styles.logoTile, { backgroundColor: t.colors.brand }]}>
                <Icon name="Activity" size={18} color="onBrand" strokeWidth={2.4} />
              </View>
              <Text variant="titleSheet" color="mist">{strings.onboarding.brand}</Text>
            </Animated.View>

            <RevealText words={s.headline} delay={animate ? 150 : 0} animate={animate} style={{ marginTop: t.spacing.xxl }} />

            {/* How: three sources add up to one timeline. */}
            <View style={{ marginTop: t.spacing.xl, gap: t.spacing.sm }}>
              {s.flow.map((label, i) => (
                <Animated.View key={label} entering={enter(flowAt + i * 110)} style={[styles.row, { gap: t.spacing.smd }]}>
                  <View style={[styles.ring, ring, { borderColor: t.colors.mist }]}>
                    <Icon name={(i === 0 ? 'Bell' : 'Plus') as IconName} size={16} color="mist" />
                  </View>
                  <Text variant="bodyLg" color="mist">{label}</Text>
                </Animated.View>
              ))}
              <Animated.View entering={enter(flowAt + s.flow.length * 110)} style={[styles.arrow, { width: ring.width }]}>
                <Icon name="ArrowDown" size={18} color="mist" />
              </Animated.View>
              <Animated.View entering={enter(flowAt + (s.flow.length + 1) * 110)} style={[styles.row, { gap: t.spacing.smd }]}>
                <View style={[styles.ring, ring, { backgroundColor: t.colors.spark, borderColor: t.colors.spark }]}>
                  <Icon name="Check" size={18} color="tileInk" strokeWidth={2.6} />
                </View>
                <Text variant="titleSheet" color="spark">{s.result}</Text>
              </Animated.View>
            </View>
          </View>

          <Animated.View entering={enter(buttonsAt)} style={[styles.bottom, { paddingHorizontal: t.spacing.xl, paddingBottom: Math.max(insets.bottom, 22), gap: t.spacing.sm }]}>
            <View style={[styles.row, { gap: t.spacing.xs }]}>
              <Icon name="ShieldCheck" size={16} color="spark" />
              <Text variant="meta" color="mist">{s.privacy}</Text>
            </View>
            <Button label={s.cta} variant="light" icon="ArrowRight" iconEnd size="lg" fullWidth
              onPress={() => router.push({ pathname: '/(onboarding)/restore', params: { mode: 'signup' } })} />
            <Button label={s.existing} variant="glass" size="md" fullWidth onPress={() => router.push('/(onboarding)/restore')} />
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerText: { justifyContent: 'center' },
  body: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  logoTile: { width: size.logoTile, height: size.logoTile, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  ring: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  arrow: { alignItems: 'center' },
  bottom: { width: '100%', alignItems: 'center' },
});
