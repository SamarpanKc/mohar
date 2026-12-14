import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as strings } from '@/i18n/en';
import { Icon, PressableScale, Text, useAnySheetOpen, useTheme, withAlpha, type IconName } from '@/ui';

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

/** Spec §5 Tab bar: floating, glass colour (no blur), with the Add button in the middle. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = insets.bottom + t.size.tabBarInset;
  const fadeHeight = Math.max(t.size.bottomFade, bottom + t.size.tabBar + t.spacing.xl);
  // Sheets on tab screens render under the bar; step aside while one is open.
  const hidden = useAnySheetOpen();
  const reduceMotion = useReducedMotion();
  const visibility = useAnimatedStyle(
    () => ({
      opacity: reduceMotion
        ? hidden ? 0 : 1
        : withTiming(hidden ? 0 : 1, { duration: t.motion.fast, easing: Easing.out(Easing.quad) }),
    }),
    [hidden, reduceMotion, t.motion.fast],
  );

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[StyleSheet.absoluteFill, visibility]}>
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
            backgroundColor: t.colors.surfaceGlass,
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
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <TabSlot key={route.key} withAdd={index === ADD_AFTER}>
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

function TabSlot({ withAdd, children }: { withAdd: boolean; children: ReactNode }) {
  if (!withAdd) return <>{children}</>;
  return (
    <>
      {children}
      <AddButton />
    </>
  );
}

function AddButton() {
  const t = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={strings.a11y.addPayment}
      onPress={() => router.push('/add')}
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
      <Icon name="Plus" size={t.size.addIcon} color="onBrand" strokeWidth={ADD_STROKE} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  add: { alignItems: 'center', justifyContent: 'center' },
});
