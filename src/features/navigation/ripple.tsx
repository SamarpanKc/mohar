// The wave a tap sends through the tabs. Same formula and numbers as the Skia Ripple shader
// (github.com/rit3zh/reacticx, MIT), worked out per tab instead of per pixel: no Skia, no snapshot
// of the bar, and the same on every Android version.
import { useCallback, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/ui';

const AMPLITUDE = 12;
const FREQUENCY = 15;
const DECAY = 8;
/** dp per second. */
const SPEED = 1200;
/** Seconds until the wave has died out, even at the far tab. */
const DURATION = 0.8;
/** How much the tapped tab itself is squeezed at the wave's full height. */
const PINCH = 0.12;
/** The light is drawn once at this size and scaled up. */
const LIGHT_SIZE = 128;
const LIGHT_OPACITY = 0.28;
const LIGHT_FADE = 4;

export type Ripple = { originX: SharedValue<number>; elapsed: SharedValue<number> };

export function useRipple(): { ripple: Ripple; startRipple: (x: number) => void } {
  const reduceMotion = useReducedMotion();
  const originX = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const startRipple = useCallback((x: number) => {
    if (reduceMotion) return;
    originX.set(x);
    elapsed.set(0);
    elapsed.set(withTiming(DURATION, { duration: DURATION * 1000, easing: Easing.linear }, (finished) => {
      if (finished) elapsed.set(0);
    }));
  }, [elapsed, originX, reduceMotion]);
  const ripple = useMemo(() => ({ originX, elapsed }), [originX, elapsed]);
  return { ripple, startRipple };
}

/** The wave's height (-1 to 1) at `distance` from the tap: nothing until it arrives, then a fading swing. */
function waveAt(distance: number, elapsed: number): number {
  'worklet';
  const time = Math.max(0, elapsed - distance / SPEED);
  return Math.sin(FREQUENCY * time) * Math.exp(-DECAY * time);
}

/** Pulls a tab toward the tap and back out as the wave passes. The tapped tab is squeezed instead. */
export function useRippleStyle({ originX, elapsed }: Ripple, centerX: number, tabWidth: number) {
  return useAnimatedStyle(() => {
    const offset = centerX - originX.get();
    const wave = waveAt(Math.abs(offset), elapsed.get());
    const side = Math.min(Math.max(offset / tabWidth, -1), 1);
    return {
      transform: [
        { translateX: -AMPLITUDE * wave * side },
        { scale: 1 - PINCH * wave * (1 - Math.abs(side)) },
      ],
    };
  });
}

/** The soft light that runs out from the tap along the bar. The bar clips it. */
export function RippleLight({ ripple, width, height }: { ripple: Ripple; width: number; height: number }) {
  const t = useTheme();
  const { originX, elapsed } = ripple;
  const style = useAnimatedStyle(() => {
    const time = elapsed.get();
    // Reaches the far end of the bar from wherever the tap was.
    const reach = Math.min(time * SPEED, width * 1.4);
    return {
      opacity: time > 0 ? LIGHT_OPACITY * Math.exp(-LIGHT_FADE * time) * (1 - time / DURATION) : 0,
      transform: [
        { translateX: originX.get() - LIGHT_SIZE / 2 },
        { scale: Math.max(0.01, (reach * 2) / LIGHT_SIZE) },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.light, { top: (height - LIGHT_SIZE) / 2 }, style]}>
      <Svg width={LIGHT_SIZE} height={LIGHT_SIZE}>
        <Defs>
          <RadialGradient id="tabRipple" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={t.colors.brandText} stopOpacity={0.15} />
            <Stop offset="0.7" stopColor={t.colors.brandText} stopOpacity={1} />
            <Stop offset="1" stopColor={t.colors.brandText} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={LIGHT_SIZE / 2} cy={LIGHT_SIZE / 2} r={LIGHT_SIZE / 2} fill="url(#tabRipple)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute', left: 0, width: LIGHT_SIZE, height: LIGHT_SIZE },
});
