import { tickHaptic } from '@/lib/haptics';
import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { hitSlopFor } from './PressableScale';
import { springs } from './theme';
import { useTheme } from './useTheme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

/** Track 52 × 32. On: brand with an onBrand knob. Off: sunken with an outlined track. */
export function Switch({ value, onValueChange, accessibilityLabel, disabled = false }: SwitchProps) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const s = t.size.switch;
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    const to = value ? 1 : 0;
    progress.set(reduceMotion ? to : withSpring(to, springs.fluid));
  }, [value, reduceMotion, progress]);

  const travel = s.width - s.knobOn - (s.height - s.knobOn);
  const restScale = s.knobOff / s.knobOn;
  const { brand, surfaceSunken, inkSubtle, onBrand } = t.colors;
  // The outline is always there and takes the track's colour when on, so nothing shifts.
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [surfaceSunken, brand]),
    borderColor: interpolateColor(progress.get(), [0, 1], [inkSubtle, brand]),
  }));
  const knobStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [inkSubtle, onBrand]),
    transform: [
      { translateX: progress.get() * travel },
      { scale: restScale + (1 - restScale) * progress.get() },
    ],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => { tickHaptic(); onValueChange(!value); }}
      hitSlop={hitSlopFor(s.width, s.height)}
      style={[
        styles.track,
        {
          width: s.width,
          height: s.height,
          borderRadius: t.radius.full,
          paddingHorizontal: (s.height - s.knobOn) / 2 - s.border,
          borderWidth: s.border,
          opacity: disabled ? t.motion.disabledOpacity : 1,
        },
        trackStyle,
      ]}>
      <Animated.View
        style={[
          { width: s.knobOn, height: s.knobOn, borderRadius: t.radius.full },
          knobStyle,
        ]}
      />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  track: { justifyContent: 'center' },
});
