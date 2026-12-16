import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion, withDelay, withSpring, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as strings } from '@/i18n/en';
import { getSettings, updateSettings } from '@/lib/settings';
import { Avatar, Button, Icon, Money, springs, Text, useTheme, type ColorToken, type IconName } from '@/ui';
import { motion, radius, size, spacing } from '@/ui/theme';

/** Rises a little and fades in, after `delay` ms, so the page reads top to bottom. */
function rise(delay: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 16 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: motion.slow })),
        transform: [{ translateY: withDelay(delay, withSpring(0, springs.fluid)) }],
      },
    };
  };
}

const BENEFIT_HUES: ColorToken[] = ['hueSky', 'hueMint', 'hueCoral'];

/** What Mohar does, shown before any question: a bank SMS becoming a payment, then three results. */
export default function IntroScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const s = strings.onboarding.intro;
  const enter = (delay: number) => (reduceMotion ? undefined : rise(delay));

  const onContinue = () => {
    router.push({ pathname: '/(onboarding)/restore', params: { mode: 'signup' } });
  };

  const onManual = async () => {
    await updateSettings({ onboarded: true });
    router.replace(getSettings().aboutAnsweredAt ? '/(tabs)' : { pathname: '/(onboarding)/about', params: { from: 'existing' } });
  };

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface, paddingTop: insets.top + t.spacing.md }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.spacing.xl, paddingBottom: t.spacing.lg }} showsVerticalScrollIndicator={false}>
        <View style={[styles.brandRow, { marginBottom: t.spacing.lg }]}>
          <View style={[styles.logoTile, { backgroundColor: t.colors.brand }]}>
            <Icon name="Activity" size={20} color="onBrand" strokeWidth={2.4} />
          </View>
          <Text variant="titleSheet" color="ink">{strings.onboarding.brand}</Text>
        </View>

        {/* The bank message, then the payment it becomes. */}
        <View accessible accessibilityLabel={s.a11yStory}>
          <Animated.View entering={enter(0)} style={[styles.smsCard, { backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.lg }]}>
            <View style={styles.smsHeader}>
              <Icon name="MessageSquareText" size={14} color="inkMuted" />
              <Text variant="caption" color="inkMuted">{s.smsFrom}</Text>
            </View>
            <Text variant="meta" color="ink" numberOfLines={2} style={{ marginTop: t.spacing.xs }}>{s.smsBody}</Text>
          </Animated.View>
          <Animated.View entering={enter(250)} style={styles.connector}>
            <Icon name="ChevronDown" size={22} color="flow" strokeWidth={2.5} />
          </Animated.View>
          <Animated.View
            entering={enter(400)}
            style={[styles.txnCard, { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, borderColor: t.colors.flow }]}>
            <Avatar kind="merchant" name={s.party} icon="Coffee" size={44} />
            <View style={styles.txnMeta}>
              <Text variant="body" color="ink" numberOfLines={1}>{s.party}</Text>
              <Text variant="meta" color="inkMuted" numberOfLines={1}>{s.meta}</Text>
            </View>
            <Money paisa={45000} direction="out" size="row" />
          </Animated.View>
        </View>

        <Animated.View entering={enter(550)} style={{ marginTop: t.spacing.xl, gap: t.spacing.xs }}>
          <Text variant="titleScreen" color="ink" accessibilityRole="header">{s.title}</Text>
          <Text variant="bodyRead" color="inkMuted">{s.text}</Text>
        </Animated.View>

        <View style={{ marginTop: t.spacing.lg, gap: t.spacing.md }}>
          {s.benefits.map((b, i) => (
            <Animated.View key={b.title} entering={enter(650 + i * 90)} style={[styles.benefit, { gap: t.spacing.smd }]}>
              <View style={[styles.benefitTile, { width: t.size.nudgeTile, height: t.size.nudgeTile, borderRadius: t.radius.md, backgroundColor: t.colors[BENEFIT_HUES[i]] }]}>
                <Icon name={b.icon as IconName} size={20} color="tileInk" />
              </View>
              <View style={styles.txnMeta}>
                <Text variant="body" color="ink">{b.title}</Text>
                <Text variant="meta" color="inkMuted">{b.text}</Text>
              </View>
            </Animated.View>
          ))}
        </View>

        <Animated.View entering={enter(950)} style={[styles.privacyRow, { marginTop: t.spacing.lg, gap: t.spacing.xs }]}>
          <Icon name="ShieldCheck" size={18} color="moneyIn" strokeWidth={2.2} />
          <Text variant="caption" color="moneyIn" style={{ flex: 1 }}>{s.privacy}</Text>
        </Animated.View>
      </ScrollView>

      <View style={[styles.bottom, { paddingHorizontal: t.spacing.xl, paddingBottom: Math.max(insets.bottom, 22) }]}>
        <Button label={s.cta} icon="ArrowRight" iconEnd size="lg" fullWidth onPress={onContinue} />
        <Button label={s.byHand} variant="ghost" size="md" fullWidth onPress={onManual} style={{ marginTop: t.spacing.xs }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  logoTile: { width: size.logoTile, height: size.logoTile, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  smsCard: { padding: spacing.md },
  smsHeader: { flexDirection: 'row', alignItems: 'center', gap: size.gap.chip },
  connector: { alignItems: 'center', paddingVertical: spacing.xs },
  txnCard: { flexDirection: 'row', alignItems: 'center', padding: spacing.smd, gap: spacing.sm, borderWidth: 1.5 },
  txnMeta: { flex: 1, gap: size.gap.hair },
  benefit: { flexDirection: 'row', alignItems: 'center' },
  benefitTile: { alignItems: 'center', justifyContent: 'center' },
  privacyRow: { flexDirection: 'row', alignItems: 'flex-start' },
  bottom: { width: '100%', alignItems: 'center' },
});
