import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as strings } from '@/i18n/en';
import { holdHaptic, tickHaptic } from '@/lib/haptics';
import { Icon, PressableScale, springs, Text, useAnySheetOpen, useTheme, withAlpha, type ColorToken, type IconName } from '@/ui';

import { RippleLight, useRipple, useRippleStyle, type Ripple } from './ripple';

const TAB_ICONS: Record<string, IconName> = {
  index: 'List',
  people: 'Users',
  month: 'ChartColumn',
  accounts: 'Wallet',
};

type QuickAction = 'paid' | 'received' | 'lend' | 'paste';

const ACTIONS: readonly { id: QuickAction; label: string; icon: IconName; color: ColorToken }[] = [
  { id: 'paid', label: strings.tabs.quickActions.paid, icon: 'ArrowUpRight', color: 'ink' },
  { id: 'received', label: strings.tabs.quickActions.received, icon: 'ArrowDownLeft', color: 'moneyIn' },
  { id: 'lend', label: strings.tabs.quickActions.lend, icon: 'HandCoins', color: 'ink' },
  { id: 'paste', label: strings.tabs.quickActions.paste, icon: 'ClipboardPaste', color: 'brandText' },
];

const ACTIVE_STROKE = 2.1;
const ADD_STROKE = 2.2;

// The expanding motion (spring, scales, one progress value moving every edge) follows
// github.com/rit3zh/expandable-bottom-tabs (MIT).
const EXPAND_SPRING = springs.fluid;
const STRIP_MIN_SCALE = 0.55;
const ICON_MIN_SCALE = 0.5;
const ACTIONS_MIN_SCALE = 0.8;
/** Icons rest at this size and grow to full size under the highlight. */
const TAB_REST_SCALE = 0.9;
/** How far past the first and last tab the highlight may swing, in tabs: inside the bar's padding. */
const HIGHLIGHT_SWING = 0.06;
/** The tabs are gone by the second point, the circle's icon starts at the first, so two icons never show at once. */
const FACE_SWAP = [0.45, 0.6] as const;
/** The Add button dips this much halfway through. */
const ADD_PULSE = 0.1;
/** Long enough for the next screen to cover the bar before it resets. */
const RESET_DELAY = 400;

/**
 * Floating dock: the tabs, and the Add button beside them. Tapping Add shrinks the tabs into a circle
 * showing the current tab, while the payment actions grow out of the button into the space they leave.
 * `expansion` runs 0 (tabs) to 1 (actions) on the UI thread and drives every part, so reversing
 * halfway is seamless. Both faces stay mounted: nothing is built during the motion.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const bottom = insets.bottom + t.size.tabBarInset;
  const fadeHeight = Math.max(t.size.bottomFade, bottom + t.size.tabBar + t.spacing.xl);
  // Sheets on tab screens render under the bar; step aside while one is open.
  const hidden = useAnySheetOpen();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const expansion = useSharedValue(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const circle = t.size.tabBar;
  const gap = t.spacing.sm;
  const rowWidth = windowWidth - t.spacing.md * 2;
  const stripWidth = rowWidth - t.size.addButton - gap;
  const actionsWidth = stripWidth - circle - gap;

  // Runs after the commit that flips touch targets, so no React work lands mid-motion.
  useEffect(() => {
    const to = open ? 1 : 0;
    expansion.set(reduceMotion ? to : withSpring(to, EXPAND_SPRING));
  }, [expansion, open, reduceMotion]);

  // Which tab the highlight is over. Moves between whole numbers, and colours every tab on the way.
  const position = useSharedValue(state.index);
  const { ripple, startRipple } = useRipple();
  // Where the tap that is changing the tab landed, until the highlight sets off.
  const tapX = useRef<number | null>(null);
  // Waits for the next screen to be drawn (two frames after the commit): putting it up can hold the
  // UI thread for 100 ms, which would freeze the highlight halfway.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        position.set(reduceMotion ? state.index : withSpring(state.index, EXPAND_SPRING));
        if (tapX.current !== null) startRipple(tapX.current);
        tapX.current = null;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [position, reduceMotion, startRipple, state.index]);

  const tabWidth = (stripWidth - t.size.tabBarPadding * 2) / state.routes.length;
  const lastTab = state.routes.length - 1;
  const highlight = useAnimatedStyle(() => ({
    transform: [{ translateX: tabWidth * Math.min(Math.max(position.get(), -HIGHLIGHT_SWING), lastTab + HIGHLIGHT_SWING) }],
  }));

  // Leaving for another screen: stay as is until it covers the bar, then be back to tabs.
  const resetLater = useCallback(() => {
    if (resetTimer.current) return;
    resetTimer.current = setTimeout(() => {
      resetTimer.current = null;
      setOpen(false);
    }, RESET_DELAY);
  }, []);
  useEffect(() => () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
  }, []);

  useEffect(() => {
    if (hidden && open) resetLater();
  }, [hidden, open, resetLater]);

  const collapse = useCallback(() => {
    tickHaptic();
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open]);

  const visibility = useAnimatedStyle(
    () => ({
      opacity: reduceMotion
        ? hidden ? 0 : 1
        : withTiming(hidden ? 0 : 1, { duration: t.motion.fast, easing: Easing.out(Easing.quad) }),
    }),
    [hidden, reduceMotion, t.motion.fast],
  );

  // Never wider than at rest, so the spring's return can't push the tabs into the Add button.
  const navFrame = useAnimatedStyle(() => ({
    width: interpolate(expansion.get(), [0, 1], [stripWidth, circle], { extrapolateLeft: Extrapolation.CLAMP }),
  }));
  const stripFace = useAnimatedStyle(() => ({
    opacity: interpolate(expansion.get(), [0, FACE_SWAP[1]], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(expansion.get(), [0, 1], [1, STRIP_MIN_SCALE], Extrapolation.CLAMP) }],
  }));
  const iconFace = useAnimatedStyle(() => ({
    opacity: interpolate(expansion.get(), [FACE_SWAP[0], 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(expansion.get(), [0, 1], [ICON_MIN_SCALE, 1], Extrapolation.CLAMP) }],
  }));
  // Starts as a circle hidden under the Add button; its left edge keeps the same gap to the tabs throughout.
  const actionsFrame = useAnimatedStyle(() => ({
    opacity: expansion.get() > 0.01 ? 1 : 0,
    width: interpolate(expansion.get(), [0, 1], [circle, actionsWidth], { extrapolateLeft: Extrapolation.CLAMP }),
    transform: [{ translateX: interpolate(expansion.get(), [0, 1], [0, -(circle + gap)], Extrapolation.CLAMP) }],
  }));
  const actionsFace = useAnimatedStyle(() => ({
    opacity: interpolate(expansion.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(expansion.get(), [0, 1], [ACTIONS_MIN_SCALE, 1], Extrapolation.CLAMP) }],
  }));

  const pick = (action: QuickAction) => {
    if (resetTimer.current) return;
    tickHaptic();
    resetLater();
    if (action === 'paste') router.push('/paste');
    else if (action === 'lend') router.push('/lend');
    else router.push({ pathname: '/add', params: { mode: action } });
  };

  const segment = [
    styles.segment,
    {
      height: circle,
      borderRadius: t.radius.full,
      // Solid, so rows scrolling behind never blur into the labels.
      backgroundColor: withAlpha(t.colors.surfaceGlass, 1),
    },
    t.shadow.shadowFloat,
  ];
  const clip = [styles.clip, { borderRadius: t.radius.full }];
  const face = { top: 0, height: circle };
  const activeIcon = TAB_ICONS[state.routes[state.index]?.name ?? ''] ?? 'CircleHelp';

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[StyleSheet.absoluteFill, visibility]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.close}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        collapsable={false}
        pointerEvents={open ? 'auto' : 'none'}
        onPress={collapse}
        style={StyleSheet.absoluteFill}
      />

      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(t.colors.surface, 0), t.colors.surface]}
        locations={[0, 0.7]}
        style={[styles.fade, { height: fadeHeight }]}
      />

      <View pointerEvents="box-none" style={[styles.dock, { left: t.spacing.md, width: rowWidth, height: circle, bottom }]}>
        <Animated.View style={[segment, styles.start, navFrame]}>
          <View style={clip}>
            <Animated.View
              collapsable={false}
              pointerEvents={open ? 'none' : 'auto'}
              accessibilityElementsHidden={open}
              importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
              accessibilityRole="tablist"
              style={[
                styles.strip,
                face,
                { left: 0, width: stripWidth, paddingHorizontal: t.size.tabBarPadding },
                styles.fromLeft,
                stripFace,
              ]}>
              <Animated.View
                style={[
                  styles.highlight,
                  {
                    left: t.size.tabBarPadding,
                    top: (circle - t.size.tabItem) / 2,
                    width: tabWidth,
                    height: t.size.tabItem,
                    borderRadius: t.radius.full,
                    backgroundColor: t.colors.brandSoft,
                  },
                  highlight,
                ]}
              />
              <RippleLight ripple={ripple} width={stripWidth} height={circle} />
              {state.routes.map((route, index) => {
                const focused = index === state.index;
                const { options } = descriptors[route.key];
                const label = typeof options.title === 'string' ? options.title : route.name;
                const left = t.size.tabBarPadding + index * tabWidth;
                const onPress = ({ nativeEvent }: GestureResponderEvent) => {
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (event.defaultPrevented) return;
                  // A screen reader's press has no position: the wave then starts at the tab's middle.
                  const x = nativeEvent.pageX - t.spacing.md;
                  const from = x >= left && x <= left + tabWidth ? x : left + tabWidth / 2;
                  if (focused) {
                    startRipple(from);
                    return;
                  }
                  tickHaptic();
                  tapX.current = from;
                  navigateToTab(route.key);
                };
                return (
                  <TabItem
                    key={route.key}
                    index={index}
                    position={position}
                    ripple={ripple}
                    width={tabWidth}
                    centerX={left + tabWidth / 2}
                    focused={focused}
                    label={label}
                    icon={TAB_ICONS[route.name] ?? 'CircleHelp'}
                    onPress={onPress}
                  />
                );
              })}
            </Animated.View>

            <Animated.View
              collapsable={false}
              pointerEvents={open ? 'auto' : 'none'}
              accessibilityElementsHidden={!open}
              importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
              style={[styles.face, face, { left: 0, width: circle }, iconFace]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.a11y.showTabs}
                onPress={collapse}
                style={styles.center}>
                <Icon name={activeIcon} size={t.size.tabIcon} color="brandText" strokeWidth={ACTIVE_STROKE} />
              </Pressable>
            </Animated.View>
          </View>
        </Animated.View>

        <Animated.View
          collapsable={false}
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          style={[segment, styles.end, actionsFrame]}>
          <View style={clip}>
            <Animated.View
              style={[
                styles.strip,
                face,
                { right: 0, width: actionsWidth, paddingHorizontal: t.size.tabBarPadding },
                styles.fromRight,
                actionsFace,
              ]}>
              {ACTIONS.map((item) => (
                <PressableScale
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={
                    item.id === 'paste' ? strings.tabs.quickActions.pasteSms : item.id === 'lend' ? strings.tabs.quickActions.lendLabel : item.label
                  }
                  onPress={() => pick(item.id)}
                  scaleTo={t.motion.pressScale.iconButton}
                  pressedStyle={{ backgroundColor: t.colors.surfaceSunken }}
                  style={[
                    styles.action,
                    { height: t.size.tabItem, minWidth: t.size.touch, borderRadius: t.radius.full, gap: t.size.gap.tight },
                  ]}>
                  <Icon name={item.icon} size={t.size.tabIcon} color={item.color} strokeWidth={ACTIVE_STROKE} />
                  <Text variant="micro" color={item.color} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                    {item.label}
                  </Text>
                </PressableScale>
              ))}
            </Animated.View>
          </View>
        </Animated.View>

        <AddButton expansion={expansion} open={open} onToggle={() => {
          tickHaptic();
          setOpen(!open);
        }} />
      </View>
    </Animated.View>
  );
}

/**
 * One tab, drawn twice: resting and active, crossfading as the highlight passes over.
 * Only opacity and scale move, so nothing is redrawn or laid out during the switch.
 */
function TabItem({ index, position, ripple, width, centerX, focused, label, icon, onPress }: {
  index: number;
  position: SharedValue<number>;
  ripple: Ripple;
  width: number;
  /** Middle of this tab, from the bar's left edge. */
  centerX: number;
  focused: boolean;
  label: string;
  icon: IconName;
  onPress: (event: GestureResponderEvent) => void;
}) {
  const t = useTheme();
  const rippled = useRippleStyle(ripple, centerX, width);
  const activeLayer = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(position.get() - index)) }));
  const restLayer = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(position.get() - index)) }));
  const grow = useAnimatedStyle(() => ({
    transform: [{ scale: TAB_REST_SCALE + (1 - TAB_REST_SCALE) * Math.max(0, 1 - Math.abs(position.get() - index)) }],
  }));
  const layer = (color: ColorToken, strokeWidth?: number) => (
    <>
      <Animated.View style={grow}>
        <Icon name={icon} size={t.size.tabIcon} color={color} strokeWidth={strokeWidth} />
      </Animated.View>
      <Text variant="micro" color={color} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </>
  );
  const inner = { paddingHorizontal: t.spacing.xxs, gap: t.size.gap.tight };
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.tab, { height: t.size.tabItem }]}>
      <Animated.View style={[StyleSheet.absoluteFill, rippled]}>
        <Animated.View style={[styles.tabLayer, inner, restLayer]}>{layer('inkMuted')}</Animated.View>
        <Animated.View style={[styles.tabLayer, inner, activeLayer]}>{layer('brandText', ACTIVE_STROKE)}</Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** Tap opens the actions, and the plus turns into a cross that closes them. Hold goes straight to a new payment. */
function AddButton({ expansion, open, onToggle }: {
  expansion: SharedValue<number>;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTheme();
  const pulse = useAnimatedStyle(() => {
    const p = Math.min(Math.max(expansion.get(), 0), 1);
    return { transform: [{ scale: 1 - ADD_PULSE * Math.sin(Math.PI * p) }] };
  });
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${expansion.get() * 45}deg` }] }));
  return (
    <Animated.View style={[styles.end, pulse]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={open ? strings.a11y.close : strings.a11y.addPayment}
        accessibilityHint={open ? undefined : strings.a11y.addPaymentHint}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        // Always set: without it, letting go of a long hold counts as a tap.
        onLongPress={() => {
          if (open) return;
          holdHaptic();
          router.push('/add');
        }}
        delayLongPress={300}
        scaleTo={t.motion.pressScale.iconButton}
        style={[
          styles.center,
          {
            width: t.size.addButton,
            height: t.size.addButton,
            borderRadius: t.radius.full,
            backgroundColor: t.colors.brand,
          },
          t.shadow.shadowFloat,
        ]}>
        <Animated.View style={turn}>
          <Icon name="Plus" size={t.size.addIcon} color="onBrand" strokeWidth={ADD_STROKE} />
        </Animated.View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dock: { position: 'absolute' },
  segment: { position: 'absolute', top: 0 },
  start: { left: 0 },
  end: { position: 'absolute', top: 0, right: 0 },
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  strip: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  // Each face scales toward the edge it is anchored to, like the bar around it.
  fromLeft: { transformOrigin: 'left' },
  fromRight: { transformOrigin: 'right' },
  face: { position: 'absolute' },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  highlight: { position: 'absolute' },
  tab: { flex: 1 },
  tabLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Sized by its label first, so the longest one still fits at large font sizes.
  action: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
});
