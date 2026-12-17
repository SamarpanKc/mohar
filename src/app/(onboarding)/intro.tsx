import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { afterSmsAnswer } from '@/features/onboarding/nextStep';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { t as strings } from '@/i18n/en';
import { captureSupported, checkSms, openAppSettings, requestSms, type Access } from '@/lib/captureAccess';
import { updateSettings } from '@/lib/settings';
import { smsReaderAvailable } from '@/lib/smsReader';
import { Avatar, Button, Icon, Money, Text, useTheme } from '@/ui';
import { motion, radius, size } from '@/ui/theme';

const s = strings.onboarding.intro;
/** The example payment on the card, in minor units. An illustration, not the user's data. */
const SAMPLE_PAISA = 45000;

/**
 * Screen 02, after Welcome's "Get started". It is also Google Play's prominent
 * disclosure: what Mohar reads and why, shown before Android's SMS prompt, which
 * only opens from "Allow SMS access". Saying no keeps everything working by hand.
 */
export default function IntroScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [sms, setSms] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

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
  const fadeIn = reduceMotion ? undefined : FadeIn.duration(motion.slow);

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.surface, paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl, paddingTop: t.spacing.xl,
          paddingBottom: insets.bottom + t.spacing.xl, gap: t.spacing.lg }}>
        <OnboardingProgress step={1} />
        <View style={[styles.row, { gap: t.spacing.sm }]}>
          <View style={[styles.logoTile, { backgroundColor: t.colors.brand }]}>
            <Icon name="Activity" size={18} color="onBrand" strokeWidth={2.4} />
          </View>
          <Text variant="titleSheet">{strings.onboarding.brand}</Text>
        </View>

        {/* A bank message turns into a payment with a name: the whole app in one picture. */}
        <View accessible accessibilityLabel={s.sampleA11y} style={{ gap: t.spacing.xs }}>
          <View style={{ backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xxs }}>
            <View style={[styles.row, { gap: t.spacing.xxs }]}>
              <Icon name="MessageSquareText" size={14} color="inkMuted" />
              <Text variant="captionCaps" color="inkMuted">{`${s.smsSender} · ${s.smsTime}`}</Text>
            </View>
            <Text variant="meta">{s.smsBody}</Text>
          </View>
          <View style={styles.center}>
            <Icon name="Activity" size={24} color="brandText" strokeWidth={2.4} />
          </View>
          <Animated.View entering={fadeIn} style={[styles.row, {
            backgroundColor: t.colors.brandSoft, borderRadius: t.radius.lg, borderWidth: t.size.hairline,
            borderColor: t.colors.brand, padding: t.spacing.md, gap: t.spacing.sm,
          }]}>
            <Avatar kind="merchant" name={s.rowName} icon="Coffee" />
            <View style={{ flex: 1, gap: t.size.gap.hair }}>
              <Text variant="body" numberOfLines={1}>{s.rowName}</Text>
              <Text variant="meta" color="inkMuted" numberOfLines={1}>{s.rowMeta}</Text>
            </View>
            <Money paisa={SAMPLE_PAISA} size="row" />
          </Animated.View>
        </View>

        <View style={{ gap: t.spacing.sm }}>
          <Text variant="titleScreen">{s.title}</Text>
          <Text variant="bodyRead" color="inkMuted">{canAsk ? s.text : s.iosText}</Text>
        </View>

        {canAsk ? (
          <View style={{ gap: t.spacing.xs }}>
            {s.points.map((point) => (
              <View key={point} style={[styles.row, styles.top, { gap: t.spacing.xs }]}>
                <Icon name="Check" size={18} color="brandText" />
                <Text variant="bodyRead" style={{ flex: 1 }}>{point}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={[styles.row, styles.top, { gap: t.spacing.xs }]}>
          <Icon name="ShieldCheck" size={18} color="moneyIn" />
          <Text variant="metaStrong" color="moneyIn" style={{ flex: 1 }}>{s.privacy}</Text>
        </View>

        <View style={{ flex: 1 }} />

        {sms === 'denied' || sms === 'blocked' ? (
          <Text variant="bodyRead" color="inkMuted" accessibilityLiveRegion="polite">
            {sms === 'blocked' ? s.blocked : s.denied}
          </Text>
        ) : null}
        {error ? <Text variant="bodyRead" color="danger" accessibilityLiveRegion="polite">{s.failed}</Text> : null}
        <View style={{ gap: t.spacing.xs }}>
          <Button size="lg" fullWidth icon="ArrowRight" iconEnd disabled={busy || (canAsk && sms === null)}
            label={primaryLabel} onPress={() => void (canAsk ? allow() : byHand())} />
          {canAsk && sms !== 'granted' ? (
            <Button variant="ghost" fullWidth disabled={busy} label={s.byHand} onPress={() => void byHand()} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { alignItems: 'flex-start' },
  center: { alignItems: 'center' },
  logoTile: { width: size.logoTile, height: size.logoTile, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
