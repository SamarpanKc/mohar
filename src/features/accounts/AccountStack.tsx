import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { AccountKind } from '@/db/schema';
import { t as strings } from '@/i18n/en';
import { accountIcon } from '@/lib/accounts';
import { tickHaptic } from '@/lib/haptics';
import {
  Button,
  Icon,
  IconButton,
  Money,
  PressableScale,
  accountGradients,
  accountPaletteOrder,
  isAccountPalette,
  motion,
  springs,
  Text,
  useTheme,
  withAlpha,
  type AccountGradient,
  type AccountPalette,
} from '@/ui';
import { useSettings } from '@/lib/settings';

import { wrap, type Deck } from './deck';
import { accountSubtitle as subtitle, accountTitle, balanceSourceLabel } from './labels';
import { timeAgo, type AccountSummary } from './useAccounts';

/**
 * Each account's gradient: the one you picked, else automatic. Accounts of one kind take that
 * kind's palettes in turn, ordered by id, so two banks never match and a card keeps its colours
 * when the stack turns or re-sorts.
 */
export function paletteFor(
  list: readonly { id: string; kind: AccountKind }[],
  picked: Readonly<Record<string, string>> = {},
): Map<string, AccountPalette> {
  const out = new Map<string, AccountPalette>();
  const byKind = new Map<AccountKind, string[]>();
  for (const a of list) byKind.set(a.kind, [...(byKind.get(a.kind) ?? []), a.id]);
  for (const [kind, ids] of byKind) {
    const order = accountPaletteOrder[kind];
    [...ids].sort().forEach((id, rank) => {
      const mine = picked[id];
      out.set(id, isAccountPalette(mine) ? mine : order[rank % order.length]);
    });
  }
  return out;
}

/**
 * A gradient that cross-fades when its colours change (a new card colour), instead of
 * snapping. The old one stays underneath until the new one is in.
 */
function FadingGradient({
  colors,
  start,
  end,
  radius,
}: {
  colors: readonly [string, string, ...string[]];
  start: { x: number; y: number };
  end: { x: number; y: number };
  radius?: number;
}) {
  const reduceMotion = useReducedMotion();
  const key = colors.join();
  const [under, setUnder] = useState(colors);
  const shown = useRef(colors);
  const fade = useSharedValue(1);
  useEffect(() => {
    if (shown.current.join() === key) return;
    setUnder(shown.current);
    shown.current = colors;
    if (reduceMotion) return;
    fade.set(0);
    fade.set(withTiming(1, { duration: motion.slow }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const top = useAnimatedStyle(() => ({ opacity: fade.value }));
  // The radius goes on each gradient itself and the wrapper clips too: a radius on a plain
  // wrapper alone does not round what is drawn inside it, so the corners showed square.
  const shape = [StyleSheet.absoluteFill, radius !== undefined ? { borderRadius: radius } : null];
  return (
    <>
      {under.join() !== key ? <LinearGradient colors={under} start={start} end={end} style={shape} /> : null}
      <Animated.View style={[shape, styles.clip, top]}>
        <LinearGradient colors={colors} start={start} end={end} style={shape} />
      </Animated.View>
    </>
  );
}

/** Let go past this share of the screen and the front card goes to the back. */
const THROW_AT = 0.25;
/** A flick this fast (dp/s) goes to the back from anywhere. */
const FLICK = 500;
/** Closer to its place than this counts as landed. */
const LANDED = 0.005;
/** How far round a removed card is when it is taken out (0.5 is out of sight). */
const NEARLY_OUT = 0.42;
/** How far the front card's corner light drifts against a swipe, as a share of it. */
const GLOW_DRIFT = 0.12;
/** Degrees the card leans while it is out at the side. */
const LEAN = 5;
/** Each card behind is this much narrower, down to MIN_SCALE. */
const SHRINK = 0.03;
const MIN_SCALE = 0.88;

type Actions = {
  onSetBalance: (id: string) => void;
  /** Pick this card's colour. */
  onColour: (id: string) => void;
  /** Merge and remove. Not offered for Cash, which always stays. */
  onMore: (id: string) => void;
  /** Absent when there is nothing to merge with. */
  onMerge?: (id: string) => void;
};

type StackProps = Actions & {
  accounts: readonly AccountSummary[];
  deck: Deck;
  masked: boolean;
  /** A card came to the front. */
  onFront: (id: string) => void;
  /** This card is being removed: it slides away, then `onLeft` runs. */
  leavingId: string | null;
  onLeft: (id: string) => void;
};

/**
 * Screen 22: the accounts as one stack. Every account has its own gradient (accountGradients
 * in the theme): the front card shows it deep, the strips above it show it bright. Swiping the
 * front card either way sends it round to the back and brings the next one forward.
 */
export function AccountStack(props: StackProps) {
  // Kept here, outside the part that restarts when a card comes or goes, so nothing blinks.
  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({});
  const byId = new Map(props.accounts.map((a) => [a.account.id, a]));
  const palettes = paletteFor(
    props.accounts.map((a) => a.account),
    useSettings().accountColors,
  );
  if (props.deck.ring.length === 0) return null;
  const cardHeight = Math.max(0, ...props.deck.ring.map((id) => heights[id] ?? 0));
  const measure = (id: string, height: number) =>
    setHeights((now) => (Math.abs((now[id] ?? 0) - height) < 0.5 ? now : { ...now, [id]: height }));
  return <Ring key={props.deck.ring.join('|')} {...props} byId={byId} palettes={palettes} cardHeight={cardHeight} onMeasure={measure} />;
}

function Ring({
  deck,
  byId,
  palettes,
  cardHeight,
  onMeasure,
  onFront,
  leavingId,
  onLeft,
  masked,
  onSetBalance,
  onColour,
  onMore,
  onMerge,
}: StackProps & {
  byId: ReadonlyMap<string, AccountSummary>;
  palettes: ReadonlyMap<string, AccountPalette>;
  cardHeight: number;
  onMeasure: (id: string, height: number) => void;
}) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  // A whole screen: halfway round, the card is just out of sight, which is where it
  // swaps from over the others to under them.
  const reach = useWindowDimensions().width;
  const { ring, front, entry } = deck;
  const n = ring.length;
  const [first] = useState(() => Math.max(0, front === null ? 0 : ring.indexOf(front)));
  const moves = n > 1 && !reduceMotion;

  /** Which card is in front, as a running count: 1.5 is the second card halfway to the back. */
  const turn = useSharedValue(moves && entry === 'flyIn' ? first + 0.5 : first);
  /** Where `turn` is heading. Always whole. */
  const target = useSharedValue(first);
  // The side each turn leaves by (1 right, -1 left). Two, so a quick second swipe
  // can go the other way while the first card is still on its way round.
  const evenSide = useSharedValue(1);
  const oddSide = useSharedValue(1);
  /** 1 right after a card was removed: the others close up from where they were. */
  const gap = useSharedValue(moves && entry === 'closeUp' ? 1 : 0);

  const held = useSharedValue(false);
  const queued = useSharedValue(false);
  const grabbed = useSharedValue(0);
  const armed = useSharedValue(false);

  // Once per ring: a ring with other cards in it is a new component.
  useEffect(() => {
    if (!moves) return;
    if (entry === 'flyIn') turn.set(withSpring(first, springs.settle));
    if (entry === 'closeUp') gap.set(withSpring(0, springs.fluid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!leavingId) return;
    if (!moves) {
      onLeft(leavingId);
      return;
    }
    turn.set(withSpring(target.get() + 0.5, springs.settle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leavingId]);

  // Removed a moment before it is out of sight, so the others close up without a pause.
  useAnimatedReaction(
    () => leavingId !== null && moves && turn.value >= target.value + NEARLY_OUT,
    (out, before) => {
      if (out && !before && leavingId !== null) scheduleOnRN(onLeft, leavingId);
    },
    [leavingId, moves, onLeft],
  );

  const swipe = useMemo(() => {
    const arrived = (at: number) => onFront(ring[wrap(at, ring.length)]);
    const sideAt = (step: number) => {
      'worklet';
      return step % 2 === 0 ? evenSide : oddSide;
    };
    return Gesture.Pan()
      .enabled(n > 1 && leavingId === null)
      .activeOffsetX([-14, 14])
      .failOffsetY([-12, 12])
      .onStart(() => {
        held.value = true;
        armed.value = false;
        // A card still on its way round finishes; this swipe throws the next one.
        queued.value = turn.value < target.value - LANDED;
        if (queued.value) return;
        cancelAnimation(turn);
        grabbed.value = Math.max(0, turn.value - target.value) * 2 * reach * sideAt(target.value).value;
      })
      .onUpdate((e) => {
        const past = Math.abs(e.translationX) > reach * THROW_AT;
        if (past !== armed.value) {
          armed.value = past;
          if (past) scheduleOnRN(tickHaptic);
        }
        if (queued.value || reduceMotion) return;
        const x = grabbed.value + e.translationX;
        sideAt(target.value).value = x < 0 ? -1 : 1;
        turn.value = target.value + Math.min(Math.abs(x) / (2 * reach), 0.5);
      })
      .onEnd((e) => {
        held.value = false;
        const way = e.translationX < 0 ? -1 : 1;
        const flicked = Math.abs(e.velocityX) > FLICK;
        const back = flicked && e.velocityX * way < 0;
        if (back || !(flicked || armed.value)) {
          if (!queued.value) turn.value = reduceMotion ? target.value : withSpring(target.value, springs.settle);
          return;
        }
        if (!armed.value) scheduleOnRN(tickHaptic);
        if (queued.value) sideAt(target.value).value = way;
        target.value += 1;
        const speed = flicked ? Math.abs(e.velocityX) / (2 * reach) : 0;
        turn.value = reduceMotion
          ? target.value
          : withSpring(target.value, queued.value ? springs.settle : { ...springs.settle, velocity: speed });
        scheduleOnRN(arrived, target.value);
      })
      .onFinalize(() => {
        // Taken over by something else mid-drag: put the card back.
        if (!held.value) return;
        held.value = false;
        if (!queued.value) turn.value = reduceMotion ? target.value : withSpring(target.value, springs.settle);
      });
  }, [armed, evenSide, grabbed, held, leavingId, n, oddSide, onFront, queued, reach, reduceMotion, ring, target, turn]);

  /** A tapped strip comes forward; the ones in front of it go round first. */
  const bringForward = (index: number) => {
    const steps = wrap(index - target.get(), n);
    if (steps === 0 || leavingId !== null) return;
    tickHaptic();
    const next = target.get() + steps;
    target.set(next);
    turn.set(reduceMotion ? next : withSpring(next, springs.settle));
    onFront(ring[index]);
  };

  const peek = t.size.accountStrip.height - t.size.accountStrip.overlap;
  return (
    <GestureDetector gesture={swipe}>
      <View style={{ height: (n - 1) * peek + cardHeight, opacity: cardHeight > 0 ? 1 : 0 }}>
        {ring.map((id, index) => {
          const summary = byId.get(id);
          return summary ? (
            <Card
              key={id}
              summary={summary}
              gradient={accountGradients[palettes.get(id) ?? 'ocean']}
              index={index}
              n={n}
              isFront={id === front}
              peek={peek}
              height={cardHeight}
              reach={reach}
              turn={turn}
              evenSide={evenSide}
              oddSide={oddSide}
              gap={gap}
              masked={masked}
              onMeasure={onMeasure}
              onPick={() => bringForward(index)}
              onSetBalance={onSetBalance}
              onColour={onColour}
              onMore={onMore}
              onMerge={onMerge}
            />
          ) : null;
        })}
      </View>
    </GestureDetector>
  );
}

function Card({
  summary,
  gradient,
  index,
  n,
  isFront,
  peek,
  height,
  reach,
  turn,
  evenSide,
  oddSide,
  gap,
  masked,
  onMeasure,
  onPick,
  onSetBalance,
  onColour,
  onMore,
  onMerge,
}: Actions & {
  summary: AccountSummary;
  gradient: AccountGradient;
  index: number;
  n: number;
  isFront: boolean;
  /** How much of each card shows above the one in front of it. */
  peek: number;
  height: number;
  reach: number;
  turn: SharedValue<number>;
  evenSide: SharedValue<number>;
  oddSide: SharedValue<number>;
  gap: SharedValue<number>;
  masked: boolean;
  onMeasure: (id: string, height: number) => void;
  onPick: () => void;
}) {
  const t = useTheme();
  const { account } = summary;
  const now = new Date();

  const place = useDerivedValue(() => {
    // Cards from the front: 0 is the front, n - 1 the back. Between n - 1 and n it is the
    // one going round, and `trip` runs 0 (front) to 1 (back), out of sight at a half.
    const from = wrap(index - turn.value, n);
    const trip = n > 1 && from > n - 1 ? n - from : 0;
    const going = trip > 0;
    const depth = going ? trip * trip * (3 - 2 * trip) * (n - 1) : from;
    const out = 1 - Math.abs(1 - 2 * trip);
    const side = Math.floor(turn.value) % 2 === 0 ? evenSide.value : oddSide.value;
    return { from, going, over: going && trip < 0.5, depth, x: side * out * reach, lean: side * out * LEAN };
  });

  const position = useAnimatedStyle(() => {
    const p = place.value;
    return {
      transform: [
        { translateX: p.x },
        { translateY: (n - 1 - p.depth + gap.value / 2) * peek },
        { rotate: `${p.lean}deg` },
        { scale: Math.max(MIN_SCALE, 1 - p.depth * SHRINK) },
      ],
    };
  });
  // On its own, so the order is only set again when it changes.
  const order = useAnimatedStyle(() => ({ zIndex: place.value.over ? n + 1 : n - Math.round(place.value.from) }));
  const frontFace = useAnimatedStyle(() => {
    const p = place.value;
    if (p.going) return { opacity: p.over ? 1 : 0 };
    return { opacity: interpolate(p.from + gap.value / 2, [0.45, 1], [1, 0], Extrapolation.CLAMP) };
  });
  const stripFace = useAnimatedStyle(() => {
    const p = place.value;
    if (p.going) return { opacity: p.over ? 0 : 1 };
    return { opacity: interpolate(p.from + gap.value / 2, [0.55, 1], [0, 1], Extrapolation.CLAMP) };
  });
  // The last card has nothing behind it to cast a shadow on.
  const shade = useAnimatedStyle(() => ({
    opacity: n > 1 ? interpolate(place.value.depth, [n - 2, n - 1], [1, 0], Extrapolation.CLAMP) : 0,
  }));

  // The corner light drifts a little against the swipe, so the card reads as lit from above.
  const glow = useAnimatedStyle(() => ({ transform: [{ translateX: -place.value.x * GLOW_DRIFT }] }));

  const radius = { borderRadius: t.radius.xl };
  const glowSize = reach * 0.9;
  return (
    <Animated.View style={[styles.card, { height }, position, order]}>
      <Animated.View style={[StyleSheet.absoluteFill, radius, { backgroundColor: gradient.strip[1] }, t.shadow.shadowStack, shade]} />
      <FadingGradient colors={gradient.strip} start={STRIP_START} end={STRIP_END} radius={t.radius.xl} />

      <Animated.View
        pointerEvents={isFront ? 'none' : 'auto'}
        accessibilityElementsHidden={isFront}
        importantForAccessibility={isFront ? 'no-hide-descendants' : 'auto'}
        style={stripFace}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={accountTitle(account)}
          onPress={onPick}
          style={[styles.strip, { height: t.size.accountStrip.height, paddingHorizontal: t.spacing.lg, paddingTop: t.spacing.sm }]}>
          <View style={styles.flex}>
            <Text variant="titleSection" color="tileInk" numberOfLines={1}>
              {account.name}
            </Text>
            <Text variant="micro" color="tileInk" numberOfLines={1}>
              {subtitle(account.kind, account.last4)}
            </Text>
          </View>
          <Money paisa={Math.abs(summary.balance)} size="card" tone="tileInk" masked={masked} direction={summary.balance < 0 ? 'reduce' : 'out'} />
        </PressableScale>
      </Animated.View>

      <Animated.View
        pointerEvents={isFront ? 'auto' : 'none'}
        accessibilityElementsHidden={!isFront}
        importantForAccessibility={isFront ? 'auto' : 'no-hide-descendants'}
        style={[StyleSheet.absoluteFill, frontFace]}>
        <View style={[StyleSheet.absoluteFill, radius, styles.clip]}>
          <FadingGradient colors={gradient.card} start={t.gradient.start} end={t.gradient.end} radius={t.radius.xl} />
          <Animated.View
            style={[
              styles.glow,
              { width: glowSize, height: glowSize, borderRadius: glowSize / 2, top: -glowSize * 0.55, right: -glowSize * 0.35 },
              glow,
            ]}>
            <LinearGradient
              colors={[withAlpha(gradient.glow, 0.34), withAlpha(gradient.glow, 0)]}
              start={GLOW_START}
              end={GLOW_END}
              style={[StyleSheet.absoluteFill, { borderRadius: glowSize / 2 }]}
            />
          </Animated.View>
        </View>
        <View
          onLayout={(e: LayoutChangeEvent) => onMeasure(account.id, e.nativeEvent.layout.height)}
          style={[styles.content, { padding: t.spacing.lg, gap: t.spacing.md }]}>
          <View style={[styles.row, { gap: t.spacing.sm }]}>
            <View style={[styles.tile, { width: t.size.nudgeTile, height: t.size.nudgeTile, borderRadius: t.radius.md, backgroundColor: t.colors.scrimLight }]}>
              <Icon name={accountIcon[account.kind]} size={22} color="mist" />
            </View>
            <View style={styles.flex}>
              <Text variant="titleSheet" color="mist" numberOfLines={1}>
                {account.institution ?? account.name}
              </Text>
              <Text variant="chip" color="mist" numberOfLines={1}>
                {subtitle(account.kind, account.last4)}
              </Text>
            </View>
            <IconButton
              icon="Palette"
              variant="glass"
              size="sm"
              accessibilityLabel={strings.accountsScreen.colour(accountTitle(account))}
              onPress={() => onColour(account.id)}
            />
            {account.kind !== 'cash' ? (
              <IconButton
                icon="EllipsisVertical"
                variant="glass"
                size="sm"
                accessibilityLabel={strings.accountsScreen.more(accountTitle(account))}
                onPress={() => onMore(account.id)}
              />
            ) : null}
          </View>
          <View style={{ gap: t.size.gap.hair }}>
            <Text variant="chip" color="mist">
              {strings.accountsScreen.balance}
            </Text>
            <Money paisa={Math.abs(summary.balance)} size="hero" tone="mist" masked={masked} direction={summary.balance < 0 ? 'reduce' : 'out'} />
            <Text variant="chip" color="mist" numberOfLines={2}>
              {balanceSourceLabel(summary, now)}
            </Text>
          </View>
          <View style={[styles.row, { gap: t.spacing.xs }]}>
            <Button variant="glass" size="sm" icon="Pencil" label={strings.accountsScreen.setBalance} onPress={() => onSetBalance(account.id)} />
            {onMerge && account.kind !== 'cash' ? (
              <Button variant="glass" size="sm" icon="ArrowLeftRight" label={strings.accountsScreen.merge} onPress={() => onMerge(account.id)} />
            ) : null}
          </View>
          <View style={[styles.row, styles.between, { borderTopWidth: t.size.hairline, borderTopColor: t.colors.scrimLight, paddingTop: t.spacing.sm, gap: t.spacing.sm }]}>
            <View style={[styles.row, { gap: t.spacing.sm }]}>
              <Text variant="metaStrong" color="mist">
                <Money paisa={summary.monthOut} size="sm" tone="mist" masked={masked} />
                {strings.accountsScreen.out}
              </Text>
              <Text variant="metaStrong" color="mist">
                <Money paisa={summary.monthIn} size="sm" direction="in" tone="spark" masked={masked} />
                {strings.accountsScreen.in}
              </Text>
            </View>
            {summary.lastActivity ? (
              <Text variant="metaStrong" color="mist">
                {timeAgo(summary.lastActivity, now, strings.time)}
              </Text>
            ) : null}
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

// The strip's light comes from the right, where its amount sits.
const STRIP_START = { x: 1, y: 0 };
const STRIP_END = { x: 0, y: 1 };
const GLOW_START = { x: 0.8, y: 0.2 };
const GLOW_END = { x: 0.2, y: 0.85 };

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  glow: { position: 'absolute' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  // Shrinks from its top edge, so the strips stay evenly spaced.
  card: { position: 'absolute', left: 0, right: 0, top: 0, transformOrigin: 'top' },
  // Its own height, not the card's: this is what the card is measured by.
  content: { position: 'absolute', left: 0, right: 0, top: 0 },
  strip: { flexDirection: 'row', alignItems: 'flex-start' },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
