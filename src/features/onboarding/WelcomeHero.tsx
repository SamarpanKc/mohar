import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { t as strings } from '@/i18n/en';
import { Icon, Money, Text, useTheme } from '@/ui';
import { radius, size, spacing } from '@/ui/theme';

// Illustration geometry (the drawing, not layout spacing): fixed so the chart and chips line up.
const ART = { height: 480, chartHeight: 340, brandTop: 58, chip: 32, chipRadius: 18 } as const;

export function WelcomeHero() {
  const t = useTheme();
  const reduceMotion = useReducedMotion();

  // Entrance animations for the chips
  const chip1Progress = useSharedValue(reduceMotion ? 1 : 0);
  const chip2Progress = useSharedValue(reduceMotion ? 1 : 0);
  const chip3Progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (!reduceMotion) {
      chip1Progress.value = withDelay(400, withTiming(1, { duration: 450 }));
      chip2Progress.value = withDelay(600, withTiming(1, { duration: 450 }));
      chip3Progress.value = withDelay(750, withTiming(1, { duration: 450 }));
    }
  }, [reduceMotion]);

  const chip1Style = useAnimatedStyle(() => ({
    opacity: chip1Progress.value,
    transform: [{ translateY: (1 - chip1Progress.value) * 16 }, { scale: 0.92 + 0.08 * chip1Progress.value }],
  }));

  const chip2Style = useAnimatedStyle(() => ({
    opacity: chip2Progress.value,
    transform: [{ translateY: (1 - chip2Progress.value) * 16 }, { scale: 0.92 + 0.08 * chip2Progress.value }],
  }));

  const chip3Style = useAnimatedStyle(() => ({
    opacity: chip3Progress.value,
    transform: [{ translateY: (1 - chip3Progress.value) * 16 }, { scale: 0.92 + 0.08 * chip3Progress.value }],
  }));

  return (
    <View style={[styles.hero, { backgroundColor: t.colors.deep, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 }]}>
      {/* Brand logo top-left */}
      <View style={styles.brandRow}>
        <View style={[styles.logoTile, { backgroundColor: t.colors.mist }]}>
          <Icon name="Activity" size={24} color="deep" strokeWidth={2.4} />
        </View>
        <Text variant="titleSheet" color="mist">
          {strings.onboarding.brand}
        </Text>
      </View>

      {/* Art box with waveform and nodes */}
      <View style={styles.artBox}>
        {/* Axis labels on the right */}
        <View style={styles.axisLabelTop}>
          <Text variant="captionCaps" color="mist" style={{ opacity: 0.75 }}>
            {strings.onboarding.welcome.moneyIn}
          </Text>
        </View>
        <View style={styles.axisLabelBottom}>
          <Text variant="captionCaps" color="mist" style={{ opacity: 0.75 }}>
            {strings.onboarding.welcome.moneyOut}
          </Text>
        </View>

        {/* SVG Guides and Waveform */}
        <Svg width="100%" height={340} viewBox="0 0 412 340" style={StyleSheet.absoluteFill}>
          {/* Dashed guide lines */}
          <Line x1="0" y1="52" x2="412" y2="52" stroke={t.colors.scrimLight} strokeWidth="1" strokeDasharray="3 7" />
          <Line x1="0" y1="170" x2="412" y2="170" stroke={t.colors.scrimLight} strokeWidth="1" strokeDasharray="3 7" />
          <Line x1="0" y1="288" x2="412" y2="288" stroke={t.colors.scrimLight} strokeWidth="1" strokeDasharray="3 7" />

          {/* The main white pulse flow line */}
          <Path
            d="M -12 170 H 76 L 126 52 L 226 288 L 276 170 H 424"
            fill="none"
            stroke={t.colors.mist}
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Node 1: Peak (Salary / Money In) - Spark green */}
          <Circle cx="126" cy="52" r="8" fill={t.colors.spark} stroke={t.colors.deep} strokeWidth="4" />

          {/* Node 2: Valley (Bhatbhateni / Money Out) - White */}
          <Circle cx="226" cy="288" r="8" fill={t.colors.mist} stroke={t.colors.deep} strokeWidth="4" />

          {/* Node 3: Flow node on right line */}
          <Circle cx="352" cy="170" r="8" fill={t.colors.flow} stroke={t.colors.mist} strokeWidth="3" />
        </Svg>

        {/* Floating Chip 1: Salary */}
        <Animated.View
          style={[
            styles.chip,
            styles.chip1,
            { backgroundColor: t.colors.surfaceRaised },
            t.shadow.shadowFloat,
            chip1Style,
          ]}>
          <View style={[styles.chipAvatar, { backgroundColor: t.colors.surfaceSunken }]}>
            <Icon name="BriefcaseBusiness" size={16} color="inkMuted" />
          </View>
          <View style={styles.chipTextCol}>
            <Text variant="caption" color="inkMuted">
              {strings.onboarding.welcome.salary}
            </Text>
            <Money paisa={8500000} direction="in" size="sm" tone="spark" />
          </View>
        </Animated.View>

        {/* Floating Chip 2: Bhatbhateni */}
        <Animated.View
          style={[
            styles.chip,
            styles.chip2,
            { backgroundColor: t.colors.surfaceRaised },
            t.shadow.shadowFloat,
            chip2Style,
          ]}>
          <View style={[styles.chipAvatar, { backgroundColor: t.colors.surfaceSunken }]}>
            <Icon name="ShoppingBag" size={16} color="inkMuted" />
          </View>
          <View style={styles.chipTextCol}>
            <Text variant="caption" color="inkMuted">
              {strings.onboarding.welcome.grocery}
            </Text>
            <Money paisa={324000} direction="out" size="sm" />
          </View>
        </Animated.View>

        {/* Floating Chip 3: Ram owes you */}
        <Animated.View
          style={[
            styles.chip,
            styles.chip3,
            { backgroundColor: t.colors.surfaceRaised },
            t.shadow.shadowFloat,
            chip3Style,
          ]}>
          <View style={[styles.chipAvatar, { backgroundColor: t.colors.hueSky }]}>
            <Text variant="caption" color="tileInk">
              RS
            </Text>
          </View>
          <View style={styles.chipTextCol}>
            <Text variant="caption" color="inkMuted">
              {strings.onboarding.welcome.ramOwes}
            </Text>
            <Money paisa={200000} direction="in" size="sm" tone="moneyIn" />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: ART.height,
    width: '100%',
    overflow: 'hidden',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: ART.brandTop,
    marginHorizontal: spacing.xl,
  },
  logoTile: {
    width: size.logoTile,
    height: size.logoTile,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artBox: {
    width: '100%',
    height: ART.chartHeight,
    marginTop: spacing.lg,
    position: 'relative',
  },
  axisLabelTop: {
    position: 'absolute',
    top: 22,
    right: 20,
    zIndex: 2,
  },
  axisLabelBottom: {
    position: 'absolute',
    bottom: 40,
    right: 20,
    zIndex: 2,
  },
  chip: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: ART.chipRadius,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
    zIndex: 10,
  },
  chipAvatar: {
    width: ART.chip,
    height: ART.chip,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipTextCol: {
    gap: size.gap.hair,
  },
  chip1: {
    top: 24,
    left: 140,
  },
  chip2: {
    bottom: 80,
    left: 24,
  },
  chip3: {
    bottom: 120,
    right: 24,
  },
});
