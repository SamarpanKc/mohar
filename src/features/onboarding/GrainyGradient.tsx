import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { colors, type ColorToken } from '@/ui/theme';

const grain = require('../../../assets/images/grain.png') as number;
const DRIFT_MS = 9000;

/** A soft round glow, drawn once; only its position moves. */
function Glow({ color, size, from, to, delay }: {
  color: ColorToken; size: number; from: [number, number]; to: [number, number]; delay: number;
}) {
  const reduceMotion = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const id = setTimeout(() => {
      p.value = withRepeat(withTiming(1, { duration: DRIFT_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    }, delay);
    return () => clearTimeout(id);
  }, [p, reduceMotion, delay]);
  const drift = useAnimatedStyle(() => ({
    transform: [
      { translateX: from[0] + (to[0] - from[0]) * p.value },
      { translateY: from[1] + (to[1] - from[1]) * p.value },
    ],
  }));
  const id = `glow-${color}`;
  return (
    <Animated.View pointerEvents="none" style={[styles.glow, { width: size, height: size }, drift]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.dark[color]} stopOpacity={0.85} />
            <Stop offset="1" stopColor={colors.dark[color]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Welcome's background: Mohar's blues as slow drifting light on near-black, with
 * film grain on top. Dark in both themes. No blur, so it runs the same on Android 10.
 */
export function GrainyGradient() {
  const { width, height } = useWindowDimensions();
  const big = Math.max(width, height) * 0.95;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[colors.dark.deep, colors.dark.surface]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      <Glow color="brand" size={big} from={[width * 0.1, -big * 0.45]} to={[-width * 0.35, -big * 0.25]} delay={0} />
      <Glow color="flow" size={big * 0.8} from={[-width * 0.5, height * 0.45]} to={[width * 0.05, height * 0.3]} delay={1200} />
      <Image source={grain} resizeMode="repeat" style={[StyleSheet.absoluteFill, styles.grain]} />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', left: 0, top: 0 },
  grain: { opacity: 0.08 },
});
