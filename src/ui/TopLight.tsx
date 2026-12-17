import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { topLight, withAlpha } from './theme';
import { useTheme } from './useTheme';

const grain = require('../../assets/images/grain.png') as number;

// Eases out instead of stopping in a line, as a two-stop gradient would.
const FALLOFF = [[0, 1], [0.25, 0.74], [0.5, 0.38], [0.75, 0.11], [1, 0]] as const;

function stops(color: string, strength: number) {
  return FALLOFF.map(([offset, share]) => (
    <Stop key={offset} offset={offset} stopColor={color} stopOpacity={strength * share} />
  ));
}

/**
 * Welcome's blue light, quieter, behind the top of a screen. Drawn once and never moves by itself.
 * It leaves as you scroll, so rows are always read on the plain surface. Cards stay opaque on top of it.
 * No blur, so Android 10 looks the same.
 */
export function TopLight({ scroll }: { scroll?: SharedValue<number> }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const { height, brand, flow, grain: grainOpacity } = topLight[t.scheme];
  const leave = useAnimatedStyle(() => {
    const y = scroll ? scroll.value : 0;
    return {
      opacity: interpolate(y, [0, height * 0.6], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: -Math.max(0, y) * 0.5 }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.light, { height }, leave]}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="topLightBrand" cx="18%" cy="0%" rx="95%" ry="100%">
            {stops(t.colors.brand, brand)}
          </RadialGradient>
          <RadialGradient id="topLightFlow" cx="100%" cy="8%" rx="70%" ry="75%">
            {stops(t.colors.flow, flow)}
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#topLightBrand)" />
        <Rect width={width} height={height} fill="url(#topLightFlow)" />
      </Svg>
      {/* Grain hides the stripes a phone screen shows in a faint gradient; the fade hides where it ends. */}
      <Image source={grain} resizeMode="repeat" style={[StyleSheet.absoluteFill, styles.grain, { opacity: grainOpacity }]} />
      <LinearGradient colors={[withAlpha(t.colors.surface, 0), t.colors.surface]} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute', top: 0, left: 0, right: 0 },
  grain: { width: '100%', height: '100%' },
});
