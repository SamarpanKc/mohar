import { useImperativeHandle, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/ui';

const RADIUS = 140;
const PEAK = 0.38;

export type TapGlowRef = { glow: (x: number, y: number) => void };

/**
 * A soft light that spreads from where you tapped and fades. It only answers a tap, it
 * never pulses on its own, and reduce motion turns it off. The parent must clip it.
 */
export function TapGlow({ ref }: { ref: Ref<TapGlowRef> }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const spread = useSharedValue(0);
  const light = useSharedValue(0);

  useImperativeHandle(ref, () => ({
    glow: (tapX, tapY) => {
      if (reduceMotion) return;
      x.value = tapX;
      y.value = tapY;
      spread.value = 0.3;
      spread.value = withTiming(1, { duration: t.motion.slow, easing: Easing.out(Easing.quad) });
      light.value = withSequence(
        withTiming(1, { duration: t.motion.fast, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: t.motion.slow, easing: Easing.in(Easing.quad) }),
      );
    },
  }), [light, reduceMotion, spread, t.motion.fast, t.motion.slow, x, y]);

  const style = useAnimatedStyle(() => ({
    opacity: light.value,
    transform: [{ translateX: x.value - RADIUS }, { translateY: y.value - RADIUS }, { scale: spread.value }],
  }));

  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[styles.glow, style]}>
      <Svg width={RADIUS * 2} height={RADIUS * 2}>
        <Defs>
          <RadialGradient id="tapGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={t.colors.mist} stopOpacity={PEAK} />
            <Stop offset="1" stopColor={t.colors.mist} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={RADIUS} cy={RADIUS} r={RADIUS} fill="url(#tapGlow)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', left: 0, top: 0, width: RADIUS * 2, height: RADIUS * 2 },
});
