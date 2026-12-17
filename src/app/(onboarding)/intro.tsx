import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useReducedMotion, withDelay, withSpring, withTiming, type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrainyGradient } from '@/features/onboarding/GrainyGradient';
import { afterSmsAnswer } from '@/features/onboarding/nextStep';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { RevealText, WORD_STAGGER } from '@/features/onboarding/RevealText';
import { t as strings } from '@/i18n/en';
import { captureSupported, checkSms, openAppSettings, requestSms, type Access } from '@/lib/captureAccess';
import { updateSettings } from '@/lib/settings';
import { smsReaderAvailable } from '@/lib/smsReader';
import { Button, Icon, Money, springs, Text, useTheme } from '@/ui';
import { motion, radius, size, spacing } from '@/ui/theme';

const s = strings.onboarding.intro;
/** The example payment on the card, in minor units. An illustration, not the user's data. */
const SAMPLE_PAISA = 45000;
/** Once per app run, like Welcome: coming back shows the page as it was left. */
let played = false;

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
 * Screen 02, after Welcome's "Get started", in Welcome's look: the dark grainy
 * gradient in both themes. It is also Google Play's prominent disclosure: what
 * Mohar reads and why, shown before Android's SMS prompt, which only opens from
 * "Allow SMS access". Saying no keeps everything working by hand.
 */
export default function IntroScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [animate] = useState(!reduceMotion && !played);
  const [sms, setSms] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => { played = true; }, []);
  // Coming back from Android settings, show what was allowed there.
  useEffect(() => {
    const refresh = () => { checkSms().then(setSms, () => setSms('denied')); };
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, []);

  const go = async (step: 'import' | 'timeline') => {
    if (step === 'import') { router.replace('/(onboarding)/import'); return; }
    await updateSettings({ onboarded: true });
    router.replace('/(tabs)');
  };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(false);
    try { await work(); } catch { setError(true); } finally { setBusy(false); }
  };
  const allow = () => run(async () => {
    if (sms === 'blocked') { await openAppSettings(); return; }
    const answer = sms === 'granted' ? sms : await requestSms();
    setSms(answer);
    const next = afterSmsAnswer(answer, smsReaderAvailable);
    if (next !== 'stay') await go(next);
  });
  const byHand = () => run(() => go('timeline'));

  const canAsk = captureSupported;
  const primaryLabel = !canAsk || sms === 'granted' ? s.continue : sms === 'blocked' ? s.openSettings : s.allow;
  const enter = (delay: number) => (animate ? rise(delay) : undefined);
  // The picture first, then the headline writes itself in, then the details.
  const headlineAt = 500;
  const detailsAt = headlineAt + s.title.length * WORD_STAGGER + 500;
  const ring = { width: 30, height: 30, borderRadius: radius.full };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <GrainyGradient />
      <ScrollView style={styles.screen}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl, paddingTop: t.spacing.md,
          paddingBottom: Math.max(insets.bottom, 22), gap: t.spacing.lg }}>
        <OnboardingProgress step={1} onDark />
        <View style={styles.row}>
          <View style={[styles.logoTile, { backgroundColor: t.colors.brand }]}>
            <Icon name="Activity" size={18} color="onBrand" strokeWidth={2.4} />
          </View>
          <Text variant="titleSheet" color="mist">{strings.onboarding.brand}</Text>
        </View>

        {/* A bank message turns into a payment with a name: the whole app in one picture. */}
        <View accessible accessibilityLabel={s.sampleA11y} style={{ gap: t.spacing.xs }}>
          <Animated.View entering={enter(0)}
            style={{ backgroundColor: t.colors.scrimLight, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xxs }}>
            <View style={[styles.row, { gap: t.spacing.xxs }]}>
              <Icon name="MessageSquareText" size={14} color="mist" />
              <Text variant="captionCaps" color="mist">{`${s.smsSender} · ${s.smsTime}`}</Text>
            </View>
            <Text variant="meta" color="mist">{s.smsBody}</Text>
          </Animated.View>
          <Animated.View entering={enter(180)} style={styles.center}>
            <Icon name="ArrowDown" size={20} color="spark" strokeWidth={2.4} />
          </Animated.View>
          <Animated.View entering={enter(300)} style={[styles.row, {
            backgroundColor: t.colors.mist, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.sm,
          }]}>
            {/* Merchants are square. */}
            <View style={[styles.tile, { backgroundColor: t.colors.spark }]}>
              <Icon name="Coffee" size={20} color="tileInk" />
            </View>
            <View style={{ flex: 1, gap: t.size.gap.hair }}>
              <Text variant="body" color="tileInk" numberOfLines={1}>{s.rowName}</Text>
              <Text variant="meta" color="deep" numberOfLines={1}>{s.rowMeta}</Text>
            </View>
            <Money paisa={SAMPLE_PAISA} size="row" tone="tileInk" />
          </Animated.View>
        </View>

        <View style={{ gap: t.spacing.sm }}>
          <RevealText words={s.title} variant="titleScreen" delay={headlineAt} animate={animate} />
          <Animated.View entering={enter(detailsAt)}>
            <Text variant="bodyLg" color="mist">{canAsk ? s.text : s.iosText}</Text>
          </Animated.View>
        </View>

        {canAsk ? (
          <View style={{ gap: t.spacing.sm }}>
            {s.points.map((point, i) => (
              <Animated.View key={point} entering={enter(detailsAt + (i + 1) * 110)} style={[styles.row, { gap: t.spacing.smd }]}>
                <View style={[styles.ring, ring, { borderColor: t.colors.mist }]}>
                  <Icon name="Check" size={15} color="mist" strokeWidth={2.6} />
                </View>
                <Text variant="bodyRead" color="mist" style={styles.fill}>{point}</Text>
              </Animated.View>
            ))}
          </View>
        ) : null}

        <View style={styles.fill} />

        <Animated.View entering={enter(detailsAt + (s.points.length + 1) * 110)} style={{ gap: t.spacing.sm }}>
          <View style={[styles.row, { gap: t.spacing.xs }]}>
            <Icon name="ShieldCheck" size={16} color="spark" />
            <Text variant="meta" color="mist" style={styles.fill}>{s.privacy}</Text>
          </View>
          {sms === 'denied' || sms === 'blocked' ? (
            <Text variant="bodyRead" color="spark" accessibilityLiveRegion="polite">
              {sms === 'blocked' ? s.blocked : s.denied}
            </Text>
          ) : null}
          {error ? <Text variant="bodyRead" color="hueCoral" accessibilityLiveRegion="polite">{s.failed}</Text> : null}
          <Button variant="light" size="lg" fullWidth icon="ArrowRight" iconEnd disabled={busy || (canAsk && sms === null)}
            label={primaryLabel} onPress={() => void (canAsk ? allow() : byHand())} />
          {canAsk && sms !== 'granted' ? (
            <Button variant="glass" size="md" fullWidth disabled={busy} label={s.byHand} onPress={() => void byHand()} />
          ) : null}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  center: { alignItems: 'center' },
  fill: { flex: 1 },
  ring: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  logoTile: { width: size.logoTile, height: size.logoTile, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  tile: { width: size.avatar, height: size.avatar, borderRadius: radius.avatarSquare, alignItems: 'center', justifyContent: 'center' },
});
