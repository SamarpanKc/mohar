import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming, type EntryAnimationsValues, type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { springs, Text, useTheme, type ColorToken } from '@/ui';
import { motion, type TypeVariant } from '@/ui/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** A hand-drawn swoosh under the key word, in a 100 × 12 box. */
const SWOOSH = 'M2 8 C 22 3, 52 2, 98 6';
const SWOOSH_LENGTH = 100;
export const WORD_STAGGER = 80;

/** Each word rises out of its own line box and fades in, one after another. */
function riseIn(delay: number): EntryExitAnimationFunction {
  return (values: EntryAnimationsValues) => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: values.targetHeight * 0.9 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: motion.slow })),
        transform: [{ translateY: withDelay(delay, withSpring(0, springs.fluid)) }],
      },
    };
  };
}

function Swoosh({ delay, color, animate }: { delay: number; color: string; animate: boolean }) {
  const offset = useSharedValue(animate ? SWOOSH_LENGTH : 0);
  useEffect(() => {
    if (animate) offset.value = withDelay(delay, withTiming(0, { duration: 420 }));
  }, [animate, delay, offset]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  return (
    <Svg viewBox="0 0 100 12" preserveAspectRatio="none" style={styles.swoosh}>
      <AnimatedPath d={SWOOSH} stroke={color} strokeWidth={3} strokeLinecap="round" fill="none"
        strokeDasharray={SWOOSH_LENGTH} animatedProps={props} />
    </Svg>
  );
}

export type Word = { text: string; key?: boolean };

/**
 * A sentence that writes itself in, word by word. Key words take `keyColor` and a
 * swoosh that draws under them once they land. Read out whole to screen readers.
 */
export function RevealText({ words, variant = 'display', color = 'mist', keyColor = 'spark', delay = 0, style, animate = true }: {
  words: readonly Word[];
  variant?: TypeVariant;
  color?: ColorToken;
  keyColor?: ColorToken;
  delay?: number;
  style?: StyleProp<ViewStyle>;
  /** False shows it at once (reduce motion, or skipped). */
  animate?: boolean;
}) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const moving = animate && !reduceMotion;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={words.map((w) => w.text).join(' ')} style={[styles.line, style]}>
      {words.map((w, i) => {
        const at = delay + i * WORD_STAGGER;
        return (
          <View key={`${w.text}-${i}`} style={styles.mask}>
            <Animated.View entering={moving ? riseIn(at) : undefined}>
              <Text variant={variant} color={w.key ? keyColor : color}>{w.text}</Text>
              {w.key ? <Swoosh delay={at + 380} color={t.colors[keyColor]} animate={moving} /> : null}
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Words wrap like text; the gap is a space at display size.
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 11 },
  // Each word rises from below its own baseline, so it looks cut out of the line.
  mask: { overflow: 'hidden', paddingBottom: 8 },
  swoosh: { position: 'absolute', left: 0, right: 0, bottom: -6, height: 10 },
});
