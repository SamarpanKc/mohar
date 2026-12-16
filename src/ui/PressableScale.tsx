import { useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion, springs } from './theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  /** Scale while pressed (spec §5: buttons 0.97, icon buttons 0.94, keys 0.96). */
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  /** Extra style while the finger is down. */
  pressedStyle?: StyleProp<ViewStyle>;
  children?: ReactNode | ((state: { pressed: boolean }) => ReactNode);
};

/** Pressable that shrinks slightly on press over 120 ms and springs back when let go. */
export function PressableScale({
  scaleTo = motion.pressScale.button,
  style,
  pressedStyle,
  children,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: PressableScaleProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  // Only re-render for a press when something on screen depends on it.
  const tracksPress = pressedStyle !== undefined || typeof children === 'function';

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (tracksPress) setPressed(true);
        scale.value = reduceMotion
          ? scaleTo
          : withTiming(scaleTo, { duration: motion.press, easing: Easing.out(Easing.quad) });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (tracksPress) setPressed(false);
        scale.value = reduceMotion ? 1 : withSpring(1, springs.fluid);
        onPressOut?.(e);
      }}
      style={[style, pressed ? pressedStyle : null, animatedStyle]}>
      {typeof children === 'function' ? children({ pressed }) : children}
    </AnimatedPressable>
  );
}

/** hitSlop that grows a control to the 48 dp minimum touch target. */
export function hitSlopFor(width: number, height: number = width) {
  const h = Math.max(0, (48 - width) / 2);
  const v = Math.max(0, (48 - height) / 2);
  return { top: v, bottom: v, left: h, right: h };
}
