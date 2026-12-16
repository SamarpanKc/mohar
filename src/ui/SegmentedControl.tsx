import { tickHaptic } from '@/lib/haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { hitSlopFor } from './PressableScale';
import { Text } from './Text';
import { springs } from './theme';
import { useTheme } from './useTheme';

export type SegmentOption<V extends string> = { value: V; label: string };

export type SegmentedControlProps<V extends string> = {
  options: readonly SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  accessibilityLabel?: string;
};

export function SegmentedControl<V extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<V>) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const pad = t.spacing.xxs;
  const gap = t.size.gap.hair;
  const count = options.length;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const optionWidth = trackWidth > 0 ? (trackWidth - pad * 2 - gap * (count - 1)) / count : 0;
  const step = optionWidth + gap;
  const end = (count - 1) * step;

  // In options, not pixels, so a resize never animates.
  const position = useSharedValue(index);
  useEffect(() => {
    position.set(reduceMotion ? index : withSpring(index, springs.fluid));
  }, [index, position, reduceMotion]);

  // The spring may swing into the track's padding, never past it.
  const thumbStyle = useAnimatedStyle(() => ({
    width: optionWidth,
    transform: [{ translateX: Math.min(Math.max(position.get() * step, -gap), end + gap) }],
  }));

  const onLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={[
        styles.track,
        { backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.full, padding: pad, gap },
      ]}>
      {optionWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              top: pad,
              left: pad,
              height: t.size.segment,
              borderRadius: t.radius.full,
              backgroundColor: t.colors.surfaceRaised,
            },
            thumbStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => { if (option.value !== value) tickHaptic(); onChange(option.value); }}
            hitSlop={hitSlopFor(0, t.size.segment)}
            style={[styles.option, { minHeight: t.size.segment, borderRadius: t.radius.full }]}>
            <Text variant="chip" color={selected ? 'ink' : 'inkMuted'} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row' },
  thumb: { position: 'absolute' },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
