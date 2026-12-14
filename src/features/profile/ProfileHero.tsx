import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as strings } from '@/i18n/en';
import { initialsOf } from '@/ui/Avatar';
import { Icon } from '@/ui/Icon';
import { hitSlopFor } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { fonts, withAlpha } from '@/ui/theme';
import { useTheme } from '@/ui/useTheme';

export type ProfileHeroProps = {
  name: string;
  photo?: string;
  onChangePhoto: () => void;
};

/**
 * Premium fluid glass control with haptic tactile response and spring-like fluid easing.
 */
function FluidGlassControl({
  onPress,
  children,
  style,
  borderRadius = 999,
  scaleTo = 0.92,
  accessibilityLabel,
}: {
  onPress?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
  scaleTo?: number;
  accessibilityLabel: string;
}) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const activeTint = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const fluidGlowStyle = useAnimatedStyle(() => ({
    opacity: activeTint.value,
  }));

  const handlePressIn = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!reduceMotion) {
      scale.value = withTiming(scaleTo, {
        duration: 130,
        easing: Easing.bezier(0.2, 0.9, 0.4, 1.0),
      });
      activeTint.value = withTiming(1, { duration: 110 });
    }
  };

  const handlePressOut = () => {
    if (!reduceMotion) {
      scale.value = withTiming(1, {
        duration: 220,
        easing: Easing.bezier(0.25, 0.1, 0.25, 1.0),
      });
      activeTint.value = withTiming(0, { duration: 180 });
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={hitSlopFor(48, 48)}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}>
      <Animated.View
        style={[
          styles.glassWrapper,
          {
            borderRadius,
            backgroundColor: t.colors.surfaceGlass,
            borderColor:
              t.scheme === 'light'
                ? withAlpha(t.colors.surfaceRaised, 0.6)
                : withAlpha(t.colors.mist, 0.25),
          },
          style,
          animatedStyle,
        ]}>
        {/* Subtle diagonal specular refraction gradient */}
        <LinearGradient
          colors={
            t.scheme === 'light'
              ? [withAlpha(t.colors.surfaceRaised, 0.70), withAlpha(t.colors.surfaceRaised, 0.2)]
              : [withAlpha(t.colors.mist, 0.2), withAlpha(t.colors.mist, 0.15)]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius }]}
        />

        {/* Fluid touch active ripple layer */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius,
              backgroundColor:
                t.scheme === 'light'
                  ? withAlpha(t.colors.brand, 0.16)
                  : withAlpha(t.colors.mist, 0.10),
            },
            fluidGlowStyle,
          ]}
        />

        {children}
      </Animated.View>
    </Pressable>
  );
}

export function ProfileHero({ name, photo, onChangePhoto }: ProfileHeroProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.heroContainer,
        {
          backgroundColor: t.colors.deep,
          borderBottomLeftRadius: 40,
          borderBottomRightRadius: 40,
        },
      ]}>
      {photo ? (
        <>
          <Image
            source={{ uri: photo }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={250}
            cachePolicy="disk"
          />
          {/* Subtle bottom gradient to enhance floating controls and masking */}
          <LinearGradient
            colors={['transparent', withAlpha(t.colors.ink, 0.55)]}
            locations={[0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
        </>
      ) : (
        /* Premium brand-to-deep gradient backdrop with monogram when no photo is set */
        <LinearGradient
          colors={t.gradient.colors}
          start={t.gradient.start}
          end={t.gradient.end}
          style={[StyleSheet.absoluteFill, styles.center]}>
          <View
            style={[
              styles.monogramHalo,
              {
                borderColor: withAlpha(t.colors.mist, 0.18),
                backgroundColor: withAlpha(t.colors.mist, 0.08),
              },
            ]}>
            <View
              style={[
                styles.monogramInner,
                {
                  backgroundColor: withAlpha(t.colors.spark, 0.95),
                },
              ]}>
              <Text
                style={{
                  fontFamily: fonts.interSemiBold,
                  fontSize: 54,
                  color: t.colors.tileInk,
                  includeFontPadding: false,
                }}>
                {initialsOf(name)}
              </Text>
            </View>
          </View>
        </LinearGradient>
      )}

      {/* Floating Glass Back Button (top-left) */}
      <View style={[styles.floatingBackPosition, { top: insets.top + 8, left: 16 }]}>
        <FluidGlassControl
          accessibilityLabel={strings.a11y.back}
          onPress={() => router.back()}
          borderRadius={22}
          scaleTo={0.9}
          style={styles.backButtonInner}>
          <Icon name="ChevronLeft" size={22} color="ink" strokeWidth={2.4} />
        </FluidGlassControl>
      </View>

      {/* Floating Glass Change Photo Pill (bottom-right) */}
      <View style={[styles.floatingEditPosition, { bottom: 20, right: 20 }]}>
        <FluidGlassControl
          accessibilityLabel={strings.profile.changePhoto}
          onPress={onChangePhoto}
          borderRadius={999}
          scaleTo={0.93}
          style={styles.editPillInner}>
          <Icon name="Camera" size={17} color="ink" strokeWidth={2.2} />
          <Text variant="chip" color="ink">
            {strings.profile.changePhoto}
          </Text>
        </FluidGlassControl>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroContainer: {
    width: '100%',
    aspectRatio: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramHalo: {
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramInner: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassWrapper: {
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingBackPosition: {
    position: 'absolute',
    zIndex: 10,
  },
  backButtonInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  floatingEditPosition: {
    position: 'absolute',
    zIndex: 10,
  },
  editPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
});
