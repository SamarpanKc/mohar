import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollOffset,
  useSharedValue,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { searchPayments, searchSummary, type SearchFilter } from '@/features/search/searchPayments';
import { t as strings } from '@/i18n/en';
import { tickHaptic } from '@/lib/haptics';
import { currentCurrency, formatMoney, maskedMoney } from '@/lib/money';
import {
  BlurSource,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Text,
  canBlur,
  type as typeStyles,
  useHideFloatingChrome,
  useTheme,
  withAlpha,
  type BlurSourceRef,
} from '@/ui';
import { BackdropBlur } from '@/ui/Blur';

import { DayCard } from './DayCard';
import { DayHeader } from './DayHeader';
import type { TimelineRow } from './queries';
import { buildFeed, type FeedItem } from './selectors';

const FILTERS: readonly SearchFilter[] = ['all', 'out', 'in', 'review'];
/** Under Android's own 8 dp: past that the list claims the finger, and a slow pull only stretches the page. */
const PULL_STARTS = 6;
const TRIGGER = 46;
const MAX_PULL = 84;
/** The top bar is gone by here, before the blurred page's top edge slides down to it. */
const BAR_GONE = 34;
const OPEN_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const CLOSE_EASING = Easing.bezier(0.4, 0, 0.6, 1);

/** 'opening' covers the pull and the glide, so nothing re-renders between finger down and search landing. */
type Phase = 'closed' | 'opening' | 'open' | 'closing';

export type PullToSearchProps = {
  /** Shared scroll offset of the Timeline FlashList (pull only activates when at top <= 2). */
  scroll: SharedValue<number>;
  /** BlurTargetView ref wrapping the Timeline list, for GPU backdrop blur during pull. */
  blurSource?: BlurSourceRef;
  topBarHeight: number;
  rows: readonly TimelineRow[];
  masked: boolean;
  /** Gets the function that opens search, for the bar's search button. */
  topBar: (openSearch: () => void) => ReactNode;
  /** Full-bleed background (e.g. TopLight) that stays pinned to the top edge while the feed pulls down. */
  background?: ReactNode;
  children: ReactNode;
};

/**
 * Pull-to-search wrapper for the Timeline. One search field does the whole trip: it follows the
 * finger down, then glides up into the header. Opened from the top bar it grows out of the search
 * button, and closing always sinks it back there.
 *
 * Everything that moves runs on the UI thread from two values, pull and progress. React only
 * renders before and after: a render in the middle holds back every animated frame until it lands.
 * That is why the search view is built ahead of time and why open lives here, not in the screen.
 */
export function PullToSearch({ scroll, blurSource, topBarHeight, rows, masked, topBar, background, children }: PullToSearchProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const s = strings.searchScreen;

  const [phase, setPhase] = useState<Phase>('closed');
  const [warm, setWarm] = useState(false);
  const [day, setDay] = useState(() => new Date().toDateString());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const listRef = useAnimatedRef<FlashListRef<FeedItem>>();
  const searchScroll = useSharedValue(0);

  // The bottom dock steps aside for the pull and the search, and comes back as search closes.
  useHideFloatingChrome(phase === 'opening' || phase === 'open');

  const pull = useSharedValue(0);
  const progress = useSharedValue(0);
  /** 1 while the field hangs from a pull, 0 while its home is the search button. */
  const fromPull = useSharedValue(0);
  /** 0 "pull", 1 "release". */
  const ready = useSharedValue(0);
  const isActive = useSharedValue(false);
  const tracking = useSharedValue(false);
  const armed = useSharedValue(false);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // Build the search view once the timeline has settled, so opening it has nothing left to build.
  const hasRows = rows.length > 0;
  useEffect(() => {
    if (warm || !hasRows || phase !== 'closed') return;
    const id = requestIdleCallback(() => setWarm(true));
    return () => cancelIdleCallback(id);
  }, [hasRows, phase, warm]);

  const onStart = useCallback(() => {
    setDay(new Date().toDateString());
    setPhase('opening');
  }, []);

  const onOpened = useCallback(() => {
    setWarm(true);
    setPhase('open');
    // After landing: the keyboard sliding in mid-glide makes both stutter.
    inputRef.current?.focus();
  }, []);

  const onClosed = useCallback(() => {
    setPhase('closed');
    setQuery('');
    setFilter('all');
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [listRef]);

  const glideOpen = useCallback(() => {
    'worklet';
    isActive.value = true;
    progress.value = withTiming(1, { duration: t.motion.slow, easing: OPEN_EASING }, (finished) => {
      if (!finished) return;
      // Out of sight under the search view by now.
      pull.value = 0;
      fromPull.value = 0;
      ready.value = 0;
      scheduleOnRN(onOpened);
    });
  }, [fromPull, isActive, onOpened, progress, pull, ready, t.motion.slow]);

  const openSearch = useCallback(() => {
    if (isActive.value) return;
    pull.value = 0;
    fromPull.value = 0;
    onStart();
    glideOpen();
  }, [fromPull, glideOpen, isActive, onStart, pull]);

  const closeSearch = useCallback(() => {
    tickHaptic();
    Keyboard.dismiss();
    setPhase('closing');
    pull.value = 0;
    fromPull.value = 0;
    progress.value = withTiming(0, { duration: t.motion.base, easing: CLOSE_EASING }, (finished) => {
      if (!finished) return;
      isActive.value = false;
      scheduleOnRN(onClosed);
    });
  }, [fromPull, isActive, onClosed, progress, pull, t.motion.base]);

  useEffect(() => {
    if (phase !== 'opening' && phase !== 'open') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSearch();
      return true;
    });
    return () => sub.remove();
  }, [closeSearch, phase]);

  const pan = useMemo(() => {
    const letGo = () => {
      'worklet';
      armed.value = false;
      ready.value = 0;
      scheduleOnRN(setPhase, 'closed');
      pull.value = withTiming(0, { duration: t.motion.base, easing: OPEN_EASING });
    };
    return Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e, manager) => {
        if (isActive.value || e.allTouches.length !== 1 || scroll.value > 2) {
          tracking.value = false;
          manager.fail();
          return;
        }
        const touch = e.allTouches[0];
        startX.value = touch.absoluteX;
        startY.value = touch.absoluteY;
        tracking.value = true;
        armed.value = false;
      })
      .onTouchesMove((e, manager) => {
        if (!tracking.value) return;
        if (isActive.value || e.allTouches.length !== 1 || scroll.value > 2) {
          tracking.value = false;
          manager.fail();
          return;
        }
        const touch = e.allTouches[0];
        const dx = touch.absoluteX - startX.value;
        const dy = touch.absoluteY - startY.value;
        // Upward scroll (into the timeline) or horizontal card swipe yields to native handlers immediately.
        if (dy < -6 || Math.abs(dx) > 14) {
          tracking.value = false;
          manager.fail();
          return;
        }
        if (dy > PULL_STARTS && dy > Math.abs(dx) * 1.35) {
          tracking.value = false;
          fromPull.value = 1;
          scheduleOnRN(onStart);
          manager.activate();
        }
      })
      .onUpdate((e) => {
        // Counts from where the pull took over, so the page moves with the very next bit of finger travel.
        const damped = MAX_PULL * (1 - Math.exp(-Math.max(0, e.translationY) / 120));
        pull.value = damped;
        if (!armed.value && damped >= TRIGGER) {
          armed.value = true;
          ready.value = withTiming(1, { duration: t.motion.fast });
          scheduleOnRN(tickHaptic);
        } else if (armed.value && damped < TRIGGER - 6) {
          armed.value = false;
          ready.value = withTiming(0, { duration: t.motion.fast });
        }
      })
      .onEnd((_e, success) => {
        if (success && armed.value) {
          armed.value = false;
          // The pull stays where the finger left it and melts away with the glide: one movement, not two.
          glideOpen();
        } else {
          letGo();
        }
      })
      .onFinalize(() => {
        tracking.value = false;
      });
  }, [armed, fromPull, glideOpen, isActive, onStart, pull, ready, scroll, startX, startY, t.motion.base, t.motion.fast, tracking]);

  const feedStyle = useAnimatedStyle(() => {
    const rest = 1 - progress.value;
    const recede = reduceMotion ? 0 : interpolate(pull.value, [0, MAX_PULL], [0, 0.016], Extrapolation.CLAMP);
    return {
      transform: [{ translateY: pull.value * rest + progress.value * 16 }, { scale: 1 - recede * rest }],
    };
  });

  // The bar sits outside the blurred page, so anything left of it would show sharp and cut off. It fades right out.
  const topBarStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(pull.value, [0, BAR_GONE], [1, 0], Extrapolation.CLAMP) *
      interpolate(progress.value, [0, 0.55], [1, 0], Extrapolation.CLAMP),
  }));

  // Blur and veil over the page while pulling, so the field is the one sharp thing.
  const focusStyle = useAnimatedStyle(() => ({
    opacity: progress.value === 1 ? 0 : interpolate(pull.value, [2, TRIGGER, MAX_PULL], [0, 0.9, 1], Extrapolation.CLAMP),
  }));

  // One page is gone before the other arrives, both ways, so their rows never show through each other.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.5], [0, 1], Extrapolation.CLAMP),
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateX: (1 - progress.value) * -t.spacing.sm }],
  }));
  const dividerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(searchScroll.value, [2, 22], [0, 1], Extrapolation.CLAMP),
  }));

  // The field's two homes: as wide as the page under a pull, or exactly over the bar's search and bell capsule.
  const side = t.spacing.md;
  const fieldTop = insets.top + t.size.topBarOffset + (t.size.topBar - t.size.pill) / 2;
  const fieldLeft = side + t.size.iconButton.md + t.spacing.xs;
  const buttonLeft = width - side - t.size.iconButton.md * 2 - t.spacing.xxs * 2;
  const hang = topBarHeight - fieldTop;
  const dropFor = (pulledBy: number) => {
    'worklet';
    return hang + interpolate(pulledBy, [0, TRIGGER, MAX_PULL], [-14, 4, 16], Extrapolation.CLAMP);
  };

  // After a pull the filters and rows ride up right under the field.
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.45, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: (fromPull.value ? dropFor(pull.value) : 20) * (1 - progress.value) }],
  }));

  const fieldStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const pulled = fromPull.value;
    const from = pulled ? side : buttonLeft;
    const scale = interpolate(pull.value, [0, TRIGGER, MAX_PULL], [0.9, 1, 1.02], Extrapolation.CLAMP);
    return {
      opacity: Math.max(
        interpolate(p, [0, 0.2], [0, 1], Extrapolation.CLAMP),
        pulled * interpolate(pull.value, [4, 26], [0, 1], Extrapolation.CLAMP),
      ),
      left: from + (fieldLeft - from) * p,
      transform: [{ translateY: pulled * dropFor(pull.value) * (1 - p) }, { scale: 1 + pulled * (scale - 1) * (1 - p) }],
    };
  });
  const inputStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.35, 1], [0, 1], Extrapolation.CLAMP),
  }));
  const pullLabelStyle = useAnimatedStyle(() => ({
    opacity: fromPull.value * (1 - ready.value) * interpolate(progress.value, [0, 0.25], [1, 0], Extrapolation.CLAMP),
  }));
  const readyLabelStyle = useAnimatedStyle(() => ({
    opacity: fromPull.value * ready.value * interpolate(progress.value, [0, 0.25], [1, 0], Extrapolation.CLAMP),
  }));
  const readyIconStyle = useAnimatedStyle(() => ({ opacity: ready.value * (1 - progress.value) }));

  const deferred = useDeferredValue(query);
  const matched = useMemo(
    () => searchPayments(rows, deferred, filter, currentCurrency().exponent),
    [deferred, filter, rows],
  );
  // Before typing, let the user scroll right through recent payments instead of a dead blank screen.
  const summary = matched ? searchSummary(matched) : null;
  const showList = warm || phase === 'open';
  const feed: FeedItem[] = useMemo(
    () => (showList ? buildFeed(matched ?? rows, new Date(day)) : []),
    [day, matched, rows, showList],
  );

  const hasRealBlur = canBlur && blurSource !== undefined;
  const veilColor = withAlpha(t.colors.surface, hasRealBlur ? 0.54 : 0.86);
  const open = phase === 'open';
  const hiddenFromReader = open ? 'auto' : 'no-hide-descendants';

  const stage = (
    <>
      {background}
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.container, feedStyle]}>{children}</Animated.View>
      </GestureDetector>
    </>
  );

  return (
    <View style={styles.container}>
      {/* BlurSource stays full-bleed and stationary so pulling/scaling the feed never exposes a seam at the top or sides. */}
      {blurSource ? <BlurSource source={blurSource}>{stage}</BlurSource> : stage}

      <Animated.View
        pointerEvents={phase === 'closed' ? 'box-none' : 'none'}
        style={[StyleSheet.absoluteFill, topBarStyle]}>
        {topBar(openSearch)}
      </Animated.View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, focusStyle]}>
        <BackdropBlur source={blurSource} dark={t.scheme === 'dark'} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: veilColor }]} />
      </Animated.View>

      {/* Its own plain view: fading one flat colour is cheap, fading a whole screen of rows is not. */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.surface }, backdropStyle]}
      />

      {/* Never collapsed: otherwise turning touch on and off re-parents, and redraws, every row in here. */}
      <View
        collapsable={false}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={hiddenFromReader}
        style={StyleSheet.absoluteFill}>
        <View style={{ paddingTop: insets.top + t.size.topBarOffset, paddingHorizontal: side }}>
          <View style={[styles.row, { minHeight: t.size.topBar }]}>
            <Animated.View style={backStyle}>
              <IconButton icon="ChevronLeft" accessibilityLabel={strings.a11y.back} onPress={closeSearch} />
            </Animated.View>
          </View>
        </View>

        <Animated.View style={[styles.flex, bodyStyle]}>
          <View
            style={{
              paddingTop: t.spacing.sm,
              paddingHorizontal: side,
              paddingBottom: t.spacing.xs,
              gap: t.spacing.sm,
            }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: t.spacing.xs }}>
              {FILTERS.map((f) => (
                <Chip
                  key={f}
                  label={s[f]}
                  state={filter === f ? 'selected' : 'default'}
                  onPress={() => {
                    tickHaptic();
                    setFilter(f);
                  }}
                />
              ))}
            </ScrollView>

            {summary && summary.count > 0 ? (
              <Text variant="meta" color="inkMuted" accessibilityLiveRegion="polite">
                {s.summary(summary.count, masked ? maskedMoney() : formatMoney(summary.out), masked ? maskedMoney() : formatMoney(summary.in))}
              </Text>
            ) : matched === null ? (
              <Text variant="meta" color="inkSubtle">
                {s.hint}
              </Text>
            ) : null}

            <Animated.View
              pointerEvents="none"
              style={[styles.headerDivider, { height: t.size.hairline, backgroundColor: t.colors.line }, dividerStyle]}
            />
          </View>

          {showList ? (
            <Results
              listRef={listRef}
              scroll={searchScroll}
              feed={feed}
              masked={masked}
              emptyTitle={matched === null ? strings.a11y.search : s.none(deferred.trim())}
              emptyText={matched === null ? s.hint : s.noneText}
            />
          ) : null}
        </Animated.View>
      </View>

      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={hiddenFromReader}
        style={[
          styles.field,
          {
            top: fieldTop,
            right: side,
            height: t.size.pill,
            borderRadius: t.radius.full,
            backgroundColor: t.colors.surfaceRaised,
            borderWidth: t.size.hairline,
            borderColor: t.colors.line,
          },
          fieldStyle,
        ]}>
        <View style={[styles.clip, { borderRadius: t.radius.full }]}>
          {/* Laid out once at its final width and revealed as the field widens, so no text is re-measured on the way. */}
          <View
            style={[
              styles.row,
              styles.fieldContent,
              {
                width: width - side - fieldLeft - t.size.hairline * 2,
                paddingLeft: t.spacing.md,
                paddingRight: t.spacing.xxs,
                gap: t.spacing.xs,
              },
            ]}>
            <View>
              <Icon name="Search" size={18} color="inkSubtle" />
              <Animated.View style={[StyleSheet.absoluteFill, readyIconStyle]}>
                <Icon name="Search" size={18} color="brandText" />
              </Animated.View>
            </View>
            <View style={[styles.flex, styles.fieldText]}>
              <Animated.View pointerEvents="none" style={[styles.label, pullLabelStyle]}>
                <Text variant="body" color="inkSubtle" numberOfLines={1}>
                  {s.pullToSearch}
                </Text>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[styles.label, readyLabelStyle]}>
                <Text variant="body" color="brandText" numberOfLines={1}>
                  {s.releaseToSearch}
                </Text>
              </Animated.View>
              <Animated.View style={inputStyle}>
                <TextInput
                  ref={inputRef}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={s.placeholder}
                  placeholderTextColor={t.colors.inkSubtle}
                  returnKeyType="search"
                  accessibilityLabel={strings.a11y.search}
                  style={[typeStyles.body, { color: t.colors.ink, includeFontPadding: false }]}
                />
              </Animated.View>
            </View>
            {query ? (
              <IconButton icon="X" variant="ghost" size="sm" accessibilityLabel={s.clear} onPress={() => setQuery('')} />
            ) : null}
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

type ResultsProps = {
  listRef: AnimatedRef<FlashListRef<FeedItem>>;
  /** Kept up to date with how far the list has scrolled. */
  scroll: SharedValue<number>;
  feed: FeedItem[];
  masked: boolean;
  emptyTitle: string;
  emptyText: string;
};

/** Memoised, so opening and closing search never re-renders the rows. */
const Results = memo(function Results({ listRef, scroll, feed, masked, emptyTitle, emptyText }: ResultsProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useScrollOffset(listRef, scroll);
  return (
    <View style={styles.flex}>
      <FlashList<FeedItem>
        ref={listRef}
        data={feed}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        extraData={masked}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={16}
        ListEmptyComponent={
          <View style={{ paddingTop: t.spacing.xl }}>
            <EmptyState icon="Search" title={emptyTitle} text={emptyText} />
          </View>
        }
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <DayHeader label={item.label} spent={item.spent} count={item.count} masked={masked} />
          ) : (
            <DayCard rows={item.rows} masked={masked} plain />
          )
        }
        contentContainerStyle={{ paddingHorizontal: t.spacing.md, paddingBottom: insets.bottom + t.spacing.xxl }}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  field: { position: 'absolute' },
  clip: { flex: 1, overflow: 'hidden' },
  fieldContent: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  fieldText: { justifyContent: 'center' },
  label: { position: 'absolute', left: 0, right: 0 },
  headerDivider: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
