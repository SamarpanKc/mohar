import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useYou } from '@/features/profile/useYou';
import { t as strings } from '@/i18n/en';
import { Avatar, canBlur, Icon, IconButton, PressableScale, SoftBlur, Text, useTheme, withAlpha, type BlurSourceRef } from '@/ui';

/** The fade is fully in after this much scrolling. */
const FADE_IN_OVER = 48;
const FADE_ALPHAS = [1, 1, 0.82, 0.38, 0];
const BLUR_ALPHAS = [0.6, 0.5, 0.36, 0.16, 0];

type TabTopBarProps = {
  variant: 'tab';
  /** "Kartik 2082"; tapping opens the month picker when `onMonthPress` is passed. */
  monthLabel: string;
  onMonthPress?: () => void;
  /** Shown only when a screen has search to open. */
  onSearchPress?: () => void;
  /** The bell opens what needs a look; the badge shows the real waiting count (hidden when 0). */
  onBellPress?: () => void;
  unreadCount?: number;
  /**
   * How far the list has scrolled. When passed, the bar floats over the list, which starts
   * `useTopBarHeight()` down, and rows melt into the background as they pass under it.
   */
  scroll?: SharedValue<number>;
  /** The `BlurSource` around that list, so the bar can blur it where the phone can. */
  blurSource?: BlurSourceRef;
};

type DetailTopBarProps = {
  variant: 'detail';
  title?: string;
  onBack?: () => void;
  /** One action on the right (44), or nothing. */
  action?: ReactNode;
};

type TitleTopBarProps = {
  variant: 'title';
  /** Big tab title: "People", "Accounts". */
  title: string;
  actions?: ReactNode;
};

export type TopBarProps = TabTopBarProps | DetailTopBarProps | TitleTopBarProps;

/** Height of the floating tab bar variant, for the list's top padding. */
export function useTopBarHeight(): number {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return insets.top + t.size.topBarOffset + t.size.topBar + t.spacing.xs;
}

/** Spec §5 Top bar. Sits below the status-bar inset + 6 on the screen background. */
export function TopBar(props: TopBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const you = useYou();

  const container = [
    styles.bar,
    {
      paddingTop: insets.top + t.size.topBarOffset,
      paddingHorizontal: t.spacing.md,
      backgroundColor: t.colors.surface,
    },
  ];

  if (props.variant === 'detail') {
    return (
      <View style={container}>
        <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
          <IconButton
            icon="ChevronLeft"
            accessibilityLabel={strings.a11y.back}
            onPress={props.onBack ?? (() => router.back())}
          />
          <Text variant="titleSection" align="center" numberOfLines={1} style={styles.flex} accessibilityRole="header">
            {props.title ?? ''}
          </Text>
          {props.action ?? <View style={{ width: t.size.iconButton.md }} />}
        </View>
      </View>
    );
  }

  if (props.variant === 'title') {
    return (
      <View style={container}>
        <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
          <Text variant="titleScreen" numberOfLines={1} style={styles.flex} accessibilityRole="header">
            {props.title}
          </Text>
          {props.actions}
        </View>
      </View>
    );
  }

  const count = props.unreadCount ?? 0;

  return (
    // Room under the tab bar to match the room above it.
    <View
      pointerEvents="box-none"
      style={[container, { paddingBottom: t.spacing.xs }, props.scroll ? [styles.floating, { backgroundColor: 'transparent' }] : null]}>
      {props.scroll ? <ScrollFade scroll={props.scroll} source={props.blurSource} /> : null}
      <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.settings}
          onPress={() => router.push('/settings')}
          onLongPress={__DEV__ ? () => router.push('/dev/ui') : undefined}
          style={[styles.avatarTarget, { width: t.size.touch, height: t.size.touch }]}>
          <Avatar kind="you" name={you.name} photo={you.photo} size={t.size.avatarTopBar} />
        </Pressable>

        {props.onMonthPress ? (
          <>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={strings.a11y.monthPicker(props.monthLabel)}
              onPress={props.onMonthPress}
              style={[
                styles.row,
                styles.monthPill,
                {
                  height: t.size.pill,
                  paddingLeft: t.size.monthPicker.paddingLeft,
                  paddingRight: t.size.monthPicker.paddingRight,
                  gap: t.spacing.xxs,
                  borderRadius: t.radius.full,
                  backgroundColor: t.colors.surfaceRaised,
                },
                t.shadow.shadowSm,
              ]}>
              <Text variant="labelStrong" numberOfLines={1} style={styles.shrink}>
                {props.monthLabel}
              </Text>
              <Icon name="ChevronDown" size={18} color="inkSubtle" />
            </PressableScale>
            <View style={styles.flex} />
          </>
        ) : (
          <Text variant="titleSheet" numberOfLines={1} accessibilityRole="header" style={styles.flex}>
            {props.monthLabel}
          </Text>
        )}

        {/* Only actions that do something: each appears once a screen passes it. */}
        {props.onSearchPress || props.onBellPress ? (
          <View
            style={[
              styles.row,
              {
                height: t.size.pill,
                paddingHorizontal: t.spacing.xxs,
                borderRadius: t.radius.full,
                backgroundColor: t.colors.surfaceRaised,
              },
              t.shadow.shadowSm,
            ]}>
            {props.onSearchPress ? (
              <IconButton icon="Search" variant="ghost" accessibilityLabel={strings.a11y.search} onPress={props.onSearchPress} />
            ) : null}
            {props.onBellPress ? (
              <IconButton
                icon="Bell"
                variant="ghost"
                badgeCount={count}
                accessibilityLabel={count > 0 ? strings.a11y.notificationsCount(count) : strings.a11y.notifications}
                onPress={props.onBellPress}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Nothing at the top of the list; once rows slide under the bar, their own colours show through as they fade out. */
function ScrollFade({ scroll, source }: { scroll: SharedValue<number>; source?: BlurSourceRef }) {
  const t = useTheme();
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(scroll.value, [0, FADE_IN_OVER], [0, 1], Extrapolation.CLAMP),
  }));
  const surface = t.colors.surface;
  const blurs = canBlur && source !== undefined;
  return (
    <Animated.View pointerEvents="none" style={[styles.fade, { bottom: blurs ? -t.spacing.xxl : -t.spacing.xl }, fade]}>
      {source ? <SoftBlur source={source} dark={t.scheme === 'dark'} /> : null}
      <LinearGradient
        // Over blur, just enough to keep the clock readable. Without it: solid behind the clock and battery, then easing out to nothing.
        colors={(blurs ? BLUR_ALPHAS : FADE_ALPHAS).map((alpha) => withAlpha(surface, alpha)) as [string, string, ...string[]]}
        locations={[0, 0.38, 0.62, 0.82, 1]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {},
  floating: { position: 'absolute', top: 0, left: 0, right: 0 },
  fade: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  monthPill: { flexShrink: 1 },
  avatarTarget: { alignItems: 'center', justifyContent: 'center' },
});
