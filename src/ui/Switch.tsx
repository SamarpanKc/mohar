import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { hitSlopFor } from './PressableScale';
import { useTheme } from './useTheme';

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
    progress.value = reduceMotion
      ? value ? 1 : 0
      : withTiming(value ? 1 : 0, { duration: t.motion.fast, easing: Easing.out(Easing.quad) });
  }, [value, reduceMotion, progress, t.motion.fast]);

  const travel = s.width - s.knobOn - (s.height - s.knobOn);
  const knobStyle = useAnimatedStyle(() => {
    const size = s.knobOff + (s.knobOn - s.knobOff) * progress.value;
    return {
      width: size,
      height: size,
      transform: [{ translateX: progress.value * travel + ((s.knobOn - size) / 2) * (1 - progress.value) }],
    };
  });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      hitSlop={hitSlopFor(s.width, s.height)}
      style={[
        styles.track,
        {
          width: s.width,
          height: s.height,
          borderRadius: t.radius.full,
          paddingHorizontal: (s.height - s.knobOn) / 2,
          backgroundColor: value ? t.colors.brand : t.colors.surfaceSunken,
          borderWidth: value ? 0 : s.border,
          borderColor: t.colors.inkSubtle,
          opacity: disabled ? t.motion.disabledOpacity : 1,
        },
      ]}>
      <Animated.View
        style={[
          { borderRadius: t.radius.full, backgroundColor: value ? t.colors.onBrand : t.colors.inkSubtle },
          knobStyle,
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { justifyContent: 'center' },
});
