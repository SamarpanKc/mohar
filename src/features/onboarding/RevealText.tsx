import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming,
  type EntryAnimationsValues, type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { springs, Text, useTheme, type ColorToken } from '@/ui';
import { motion, type TypeVariant } from '@/ui/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** A hand-drawn swoosh under the key word, in a 100 × 12 box. */
const SWOOSH = 'M2 8 C 22 3, 52 2, 98 6';
const SWOOSH_LENGTH = 100;
/** The light that runs along the swoosh once it is drawn. */
const GLINT = 26;
export const WORD_STAGGER = 80;
/** How long a key word takes to settle, colour and underline included. */
export const KEY_WORD_MS = 1300;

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

/** The swoosh draws in as a gradient, then a glint of light runs along it once. */
function Swoosh({ delay, animate, from, to }: { delay: number; animate: boolean; from: string; to: string }) {
  const draw = useSharedValue(animate ? SWOOSH_LENGTH : 0);
  const glint = useSharedValue(animate ? SWOOSH_LENGTH + GLINT : -SWOOSH_LENGTH);
  useEffect(() => {
    if (!animate) return;
    draw.value = withDelay(delay, withTiming(0, { duration: 520, easing: Easing.out(Easing.cubic) }));
    glint.value = withDelay(delay + 420, withTiming(-SWOOSH_LENGTH, { duration: 700, easing: Easing.inOut(Easing.quad) }));
  }, [animate, delay, draw, glint]);
  const drawn = useAnimatedProps(() => ({ strokeDashoffset: draw.value }));
  const running = useAnimatedProps(() => ({ strokeDashoffset: glint.value }));
  return (
    <Svg viewBox="0 0 100 12" preserveAspectRatio="none" style={styles.swoosh}>
      <Defs>
        <LinearGradient id="swoosh" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={to} stopOpacity={0.9} />
          <Stop offset="0.55" stopColor={from} />
          <Stop offset="1" stopColor={from} stopOpacity={0.6} />
        </LinearGradient>
      </Defs>
      <AnimatedPath d={SWOOSH} stroke="url(#swoosh)" strokeWidth={3.2} strokeLinecap="round" fill="none"
        strokeDasharray={SWOOSH_LENGTH} animatedProps={drawn} />
      <AnimatedPath d={SWOOSH} stroke="white" strokeOpacity={0.85} strokeWidth={3.2} strokeLinecap="round" fill="none"
        strokeDasharray={[GLINT, SWOOSH_LENGTH * 2]} animatedProps={running} />
    </Svg>
  );
}

/**
 * The key word comes out of a haze: two soft copies drift together into it while it
 * fades up, then a wave of colour washes across it from the left. No blur, so it
 * looks the same on Android 10.
 */
function KeyWord({ text, variant, color, keyColor, delay, animate }: {
  text: string; variant: TypeVariant; color: ColorToken; keyColor: ColorToken; delay: number; animate: boolean;
}) {
  const t = useTheme();
  const haze = useSharedValue(animate ? 1 : 0);
  const wave = useSharedValue(animate ? 0 : 1);
  const width = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    haze.value = withDelay(delay, withSpring(0, springs.settle));
    wave.value = withDelay(delay + 260, withTiming(1, { duration: 480, easing: Easing.inOut(Easing.cubic) }));
  }, [animate, delay, haze, wave]);
  const ghostLeft = useAnimatedStyle(() => ({ opacity: haze.value * 0.4, transform: [{ translateX: -9 * haze.value }, { scale: 1 + 0.06 * haze.value }] }));
  const ghostRight = useAnimatedStyle(() => ({ opacity: haze.value * 0.4, transform: [{ translateX: 9 * haze.value }, { scale: 1 + 0.06 * haze.value }] }));
  const washed = useAnimatedStyle(() => ({ width: width.value * wave.value }));
  return (
    <View onLayout={(e) => { width.value = e.nativeEvent.layout.width; }}>
      <Animated.View style={[StyleSheet.absoluteFill, ghostLeft]}>
        <Text variant={variant} color={keyColor}>{text}</Text>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, ghostRight]}>
        <Text variant={variant} color={keyColor}>{text}</Text>
      </Animated.View>
      <Text variant={variant} color={color}>{text}</Text>
      {/* The colour wave: the same word in the key colour, uncovered left to right. */}
      <Animated.View style={[styles.wash, washed]}>
        <Text variant={variant} color={keyColor} numberOfLines={1} style={styles.noWrap}>{text}</Text>
      </Animated.View>
      <Swoosh delay={delay + 420} animate={animate} from={t.colors[keyColor]} to={t.colors.flow} />
    </View>
  );
}

export type Word = { text: string; key?: boolean };

/**
 * A sentence that writes itself in, word by word. Key words come out of a haze,
 * take `keyColor` in a wave, and get a gradient swoosh. Read out whole to screen readers.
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
  const reduceMotion = useReducedMotion();
  const moving = animate && !reduceMotion;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={words.map((w) => w.text).join(' ')} style={[styles.line, style]}>
      {words.map((w, i) => {
        const at = delay + i * WORD_STAGGER;
        return (
          <View key={`${w.text}-${i}`} style={styles.mask}>
            <Animated.View entering={moving ? riseIn(at) : undefined}>
              {w.key
                ? <KeyWord text={w.text} variant={variant} color={color} keyColor={keyColor} delay={at + 200} animate={moving} />
                : <Text variant={variant} color={color}>{w.text}</Text>}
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
  // Each word rises from below its own line, so it looks cut out of it. The padding
  // keeps descenders (g, y) and the swoosh inside; the negative margin pulls lines close.
  mask: { overflow: 'hidden', paddingHorizontal: 10, marginHorizontal: -10, paddingBottom: 14, marginBottom: -16 },
  swoosh: { position: 'absolute', left: 0, right: 0, bottom: -8, height: 11 },
  wash: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  noWrap: { width: 400 },
});
