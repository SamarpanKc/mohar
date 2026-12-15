import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { t as strings } from '@/i18n/en';
import { holdHaptic, tickHaptic } from '@/lib/haptics';
import { Icon, PressableScale, Text, useAnySheetOpen, useTheme, withAlpha, type IconName } from '@/ui';

import { QuickMenu, type QuickAction } from './QuickMenu';

const TAB_ICONS: Record<string, IconName> = {
  index: 'List',
  people: 'Users',
  month: 'ChartColumn',
  accounts: 'Wallet',
};

const ACTIVE_STROKE = 2.1;
const ADD_STROKE = 2.2;
// Add sits in the middle: after the second tab.
const ADD_AFTER = 1;
// Fast off the mark, long soft landing, no overshoot.
const RISE_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const SINK_EASING = Easing.bezier(0.4, 0, 0.6, 1);

/** Spec §5 Tab bar: floating, solid glass colour (no blur), with the Add button in the middle. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = insets.bottom + t.size.tabBarInset;
  const fadeHeight = Math.max(t.size.bottomFade, bottom + t.size.tabBar + t.spacing.xl);
  // Sheets on tab screens render under the bar; step aside while one is open.
  const hidden = useAnySheetOpen();
  const reduceMotion = useReducedMotion();
  const [quickOpen, setQuickOpen] = useState(false);
  // Stays drawn until it has finished sinking back into the button.
  const [quickShown, setQuickShown] = useState(false);
  const quick = useSharedValue(0);

  const closeQuick = useCallback(() => setQuickOpen(false), []);
  const unmountQuick = useCallback(() => setQuickShown(false), []);

  useEffect(() => {
    if (!quickShown) return;
    const to = quickOpen ? 1 : 0;
    if (reduceMotion) {
      quick.value = to;
      if (!quickOpen) unmountQuick();
      return;
    }
    quick.value = withTiming(
      to,
      { duration: quickOpen ? t.motion.slow : t.motion.base, easing: quickOpen ? RISE_EASING : SINK_EASING },
      (finished) => {
        if (finished && to === 0) scheduleOnRN(unmountQuick);
      },
    );
  }, [quick, quickOpen, quickShown, reduceMotion, t.motion.base, t.motion.slow, unmountQuick]);

  useEffect(() => {
    if (hidden) closeQuick();
  }, [hidden, closeQuick]);

  useEffect(() => {
    if (!quickOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeQuick();
      return true;
    });
    return () => sub.remove();
  }, [quickOpen, closeQuick]);

  const visibility = useAnimatedStyle(
    () => ({
      opacity: reduceMotion
        ? hidden ? 0 : 1
        : withTiming(hidden ? 0 : 1, { duration: t.motion.fast, easing: Easing.out(Easing.quad) }),
    }),
    [hidden, reduceMotion, t.motion.fast],
  );

  const openQuick = () => {
    if (quickOpen) return;
    holdHaptic();
    setQuickShown(true);
    setQuickOpen(true);
  };

  const dismissQuick = () => {
    tickHaptic();
    closeQuick();
  };

  const runQuick = (action: QuickAction) => {
    tickHaptic();
    closeQuick();
    if (action === 'paste') router.push('/paste');
    else router.push({ pathname: '/add', params: { mode: action } });
  };

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[StyleSheet.absoluteFill, visibility]}>
      {quickShown ? (
        <QuickMenu progress={quick} open={quickOpen} bottom={bottom + t.size.tabBar + t.spacing.xxs} onPick={runQuick} onClose={dismissQuick} />
      ) : null}

      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(t.colors.surface, 0), t.colors.surface]}
        locations={[0, 0.7]}
        style={[styles.fade, { height: fadeHeight }]}
      />
      <View
        style={[
          styles.bar,
          {
            left: t.spacing.md,
            right: t.spacing.md,
            bottom,
            height: t.size.tabBar,
            paddingHorizontal: t.size.tabBarPadding,
            borderRadius: t.radius.full,
            // Solid, so rows scrolling behind never blur into the labels.
            backgroundColor: withAlpha(t.colors.surfaceGlass, 1),
            borderWidth: t.size.hairline,
            borderColor: t.colors.line,
          },
          t.shadow.shadowFloat,
        ]}
        accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const onPress = () => {
            closeQuick();
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <TabSlot key={route.key} add={index === ADD_AFTER ? <AddButton progress={quick} open={quickOpen} onHold={openQuick} onClose={dismissQuick} /> : null}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={onPress}
                style={[
                  styles.tab,
                  {
                    height: t.size.tabItem,
                    borderRadius: t.radius.full,
                    gap: t.size.gap.tight,
                    backgroundColor: focused ? t.colors.brandSoft : 'transparent',
                  },
                ]}>
                <Icon
                  name={TAB_ICONS[route.name] ?? 'CircleHelp'}
                  size={t.size.tabIcon}
                  color={focused ? 'brandText' : 'inkMuted'}
                  strokeWidth={focused ? ACTIVE_STROKE : undefined}
                />
                <Text variant="micro" color={focused ? 'brandText' : 'inkMuted'} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {label}
                </Text>
              </Pressable>
            </TabSlot>
          );
        })}
      </View>
    </Animated.View>
  );
}

function TabSlot({ add, children }: { add: ReactNode; children: ReactNode }) {
  return (
    <>
      {children}
      {add}
    </>
  );
}

/** Tap adds a payment, hold opens the menu. While it is open the plus turns into a cross that closes it. */
function AddButton({ progress, open, onHold, onClose }: {
  progress: SharedValue<number>;
  open: boolean;
  onHold: () => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 45}deg` }] }));
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={open ? strings.a11y.close : strings.a11y.addPayment}
      accessibilityHint={open ? undefined : strings.a11y.addPaymentHint}
      onPress={open ? onClose : () => router.push('/add')}
      // Always set: without it, letting go of the hold that opened the menu counts as a tap and closes it.
      onLongPress={onHold}
      delayLongPress={300}
      scaleTo={t.motion.pressScale.iconButton}
      style={[
        styles.add,
        {
          width: t.size.addButton,
          height: t.size.addButton,
          marginHorizontal: t.spacing.xxs,
          borderRadius: t.radius.full,
          backgroundColor: t.colors.brand,
        },
      ]}>
      <Animated.View style={turn}>
        <Icon name="Plus" size={t.size.addIcon} color="onBrand" strokeWidth={ADD_STROKE} />
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  add: { alignItems: 'center', justifyContent: 'center' },
});
