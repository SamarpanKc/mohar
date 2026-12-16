import { useRecyclingState } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BatchChoice } from '@/db/mutations';
import type { TimelineRow } from '@/features/timeline/queries';
import { t as strings } from '@/i18n/en';
import { formatWhen } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { Avatar, Button, Chip, Icon, Money, Text, springs, toIconName, useTheme } from '@/ui';

import { newestFirst } from './keys';
import type { ReviewGroup } from './useReviewQueue';

const ACCEPT_SWIPE = 64;
/** Enough to recognise a group without opening it. */
const LATEST_SHOWN = 3;
/** Category chips before More: two and More fit on one line. */
const CATEGORY_CHIPS = 2;

export function ReviewGroupCard({
  group,
  rowsById,
  masked,
  onSort,
  onOpenMore,
  onOpenName,
  onSwiped,
}: {
  group: ReviewGroup;
  rowsById: ReadonlyMap<string, TimelineRow>;
  masked: boolean;
  onSort: (paymentIds: readonly string[], choice: BatchChoice) => void;
  onOpenMore: (paymentIds: readonly string[]) => void;
  onOpenName?: (paymentIds: readonly string[]) => void;
  /** The suggestion was accepted with a swipe. */
  onSwiped?: () => void;
}) {
  const t = useTheme();
  const s = strings.review;
  const reduceMotion = useReducedMotion();

  // The list reuses cards for other groups: what was opened or ticked belongs to this one only.
  const [splitting, setSplitting] = useRecyclingState(false, [group.key]);
  const [excludedIds, setExcludedIds] = useRecyclingState<Set<string>>(() => new Set(), [group.key]);

  const activeIds = useMemo(() => {
    const picked = splitting ? group.paymentIds.filter((id) => !excludedIds.has(id)) : group.paymentIds;
    // Once the picked ones are filed, only the unticked are left: start over with all of them.
    return picked.length > 0 ? picked : group.paymentIds;
  }, [excludedIds, group.paymentIds, splitting]);

  const payments = useMemo(
    () => newestFirst(group.paymentIds.map((id) => rowsById.get(id)).filter((row): row is TimelineRow => Boolean(row))),
    [group.paymentIds, rowsById],
  );

  const isPerson = group.partyKind === 'person';
  const primaryChoice: BatchChoice | null = useMemo(() => {
    if (isPerson) {
      return group.direction === 'in'
        ? { kind: 'person', action: 'repaid', label: s.personChips.paidBack }
        : { kind: 'person', action: 'lent', label: s.personChips.lent };
    }
    if (!group.suggested) return null;
    return { kind: 'category', categoryId: group.suggested.id, categoryName: group.suggested.name };
  }, [group.direction, group.suggested, isPerson, s.personChips.lent, s.personChips.paidBack]);

  const acceptPrimary = useCallback(() => {
    if (!primaryChoice || activeIds.length === 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSort(activeIds, primaryChoice);
  }, [activeIds, onSort, primaryChoice]);

  const acceptSwipe = useCallback(() => {
    acceptPrimary();
    onSwiped?.();
  }, [acceptPrimary, onSwiped]);

  const tx = useSharedValue(0);
  useEffect(() => {
    tx.set(0);
  }, [group.key, tx]);
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(Boolean(primaryChoice && activeIds.length > 0))
        .activeOffsetX([-20, 20])
        .failOffsetY([-15, 15])
        .onUpdate((e) => {
          if (reduceMotion) return;
          tx.value = Math.max(0, Math.min(96, e.translationX * 0.65));
        })
        .onEnd((e) => {
          if (e.translationX > ACCEPT_SWIPE && primaryChoice && activeIds.length > 0) {
            scheduleOnRN(acceptSwipe);
          }
        })
        .onFinalize(() => {
          tx.value = reduceMotion ? 0 : withSpring(0, springs.fluid);
        }),
    [acceptSwipe, activeIds.length, primaryChoice, reduceMotion, tx],
  );

  const cardMotion = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  const backdropMotion = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, tx.value / ACCEPT_SWIPE)) }));

  const toggleRow = (id: string) => {
    setExcludedIds(() => {
      const next = new Set(group.paymentIds.filter((other) => !activeIds.includes(other)));
      if (next.has(id)) next.delete(id);
      else if (group.paymentIds.length - next.size > 1) next.add(id);
      return next;
    });
  };

  const primaryLabel = primaryChoice
    ? splitting && activeIds.length < group.count
      ? s.sortSelected(activeIds.length, primaryChoice.kind === 'category' ? primaryChoice.categoryName : primaryChoice.label)
      : `${primaryChoice.kind === 'category' ? primaryChoice.categoryName : primaryChoice.label}?`
    : null;

  // Say how many payments get the name: a group of unnamed payments can hold several shops.
  const nameLabel =
    activeIds.length < group.count
      ? s.nameSome(activeIds.length)
      : group.count === 1
        ? s.addName
        : group.merchantCode
          ? s.nameShop
          : s.nameAll(group.count);
  const canName = !group.partyId && Boolean(onOpenName) && activeIds.length > 0;

  const countText = group.count === 1 ? formatWhen(new Date(group.latestAt)) : masked ? s.groupCount(group.count) : s.groupPayments(group.count, formatMoney(group.totalAmount, group.direction));
  const metaText = [countText, group.subtitle].filter(Boolean).join(' · ');

  return (
    <View style={styles.wrapper}>
      {primaryChoice ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.swipeBg,
            {
              backgroundColor: t.colors.moneyInSoft,
              borderRadius: t.radius.xl,
              paddingHorizontal: t.spacing.lg,
              gap: t.spacing.xs,
            },
            backdropMotion,
          ]}>
          <Icon name="Check" size={20} color="moneyIn" strokeWidth={2.4} />
          <Text variant="chip" color="moneyIn">
            {primaryChoice.kind === 'category' ? primaryChoice.categoryName : primaryChoice.label}
          </Text>
        </Animated.View>
      ) : null}

      <GestureDetector gesture={swipe}>
        <Animated.View
          style={[
            {
              backgroundColor: t.colors.surfaceRaised,
              borderRadius: t.radius.xl,
              padding: t.spacing.md,
              gap: t.spacing.sm,
            },
            cardMotion,
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={group.count > 1 ? { expanded: splitting } : undefined}
            onPress={() => {
              if (group.count > 1) setSplitting((v) => !v);
              else if (group.paymentIds[0]) router.push({ pathname: '/payment/[id]', params: { id: group.paymentIds[0] } });
            }}
            style={[styles.header, { gap: t.spacing.sm }]}>
            {isPerson ? (
              <Avatar kind="person" name={group.title} hue={group.partyHue ?? 'sky'} size={t.size.plainRow.avatar} />
            ) : group.partyId || group.merchantCode || group.count === 1 ? (
              <Avatar kind="merchant" name={group.title} icon={toIconName(group.icon)} size={t.size.plainRow.avatar} />
            ) : null}
            <View style={[styles.flex, { gap: t.size.gap.hair }]}>
              <Text variant="body" numberOfLines={2}>
                {group.title}
              </Text>
              <Text variant="meta" color="inkMuted" numberOfLines={2}>
                {metaText}
              </Text>
            </View>
            {group.count === 1 ? (
              <Money paisa={group.totalAmount} direction={group.direction} size="row" masked={masked} />
            ) : null}
          </Pressable>

          {group.count > 1 && !splitting ? (
            <View style={{ gap: t.spacing.xxs }}>
              {payments.slice(0, LATEST_SHOWN).map((item) => (
                <View key={item.id} style={[styles.splitRow, { gap: t.spacing.sm }]}>
                  <Text variant="meta" color="inkMuted" style={styles.flex} numberOfLines={1}>
                    {formatWhen(new Date(item.occurredAt))}
                  </Text>
                  <Money paisa={item.amount} direction={group.direction} size="sm" masked={masked} />
                </View>
              ))}
            </View>
          ) : null}

          {canName || group.highVariance || splitting ? (
            <View style={[styles.chips, { columnGap: t.spacing.md, rowGap: t.spacing.xs }]}>
              {canName ? (
                <Button variant="secondary" size="sm" icon="Pencil" label={nameLabel} onPress={() => onOpenName?.(activeIds)} />
              ) : null}
              {group.highVariance || splitting ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={t.spacing.xs}
                  onPress={() => {
                    setSplitting((v) => !v);
                    setExcludedIds(new Set());
                  }}
                  style={[styles.splitToggle, { gap: t.spacing.xxs, minHeight: t.size.button.sm }]}>
                  <Icon name="Split" size={14} color="brandText" />
                  <Text variant="chip" color="brandText">
                    {splitting ? s.hideSplit : s.notSameSplit}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {splitting ? (
            <View
              style={{
                borderTopWidth: t.size.hairline,
                borderTopColor: t.colors.line,
                paddingTop: t.spacing.xs,
                gap: t.spacing.xxs,
              }}>
              {payments.map((item) => {
                const { id } = item;
                const checked = activeIds.includes(id);
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => toggleRow(id)}
                    style={[
                      styles.splitRow,
                      { minHeight: t.size.touch, paddingHorizontal: t.spacing.xxs, gap: t.spacing.sm },
                    ]}>
                    <View
                      style={[
                        styles.checkbox,
                        {
                          width: 22,
                          height: 22,
                          borderRadius: t.radius.sm,
                          backgroundColor: checked ? t.colors.brand : 'transparent',
                          borderWidth: checked ? 0 : 1.5,
                          borderColor: t.colors.inkSubtle,
                        },
                      ]}>
                      {checked ? <Icon name="Check" size={14} color="onBrand" strokeWidth={2.5} /> : null}
                    </View>
                    <Text variant="meta" color="inkMuted" style={styles.flex} numberOfLines={1}>
                      {formatWhen(new Date(item.occurredAt))}
                    </Text>
                    <Money paisa={item.amount} direction={group.direction} size="row" masked={masked} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={[styles.chips, { gap: t.spacing.xs }]}>
            {isPerson ? (
              <>
                {primaryChoice && primaryLabel ? (
                  <Chip
                    state="suggested"
                    icon={group.direction === 'in' ? 'ArrowDownLeft' : 'ArrowUpRight'}
                    label={primaryLabel}
                    onPress={acceptPrimary}
                  />
                ) : null}
                {group.direction === 'out' ? (
                  <Chip
                    label={s.personChips.paidBack}
                    icon="ArrowUpRight"
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      onSort(activeIds, { kind: 'person', action: 'repaid', label: s.personChips.paidBack });
                    }}
                  />
                ) : null}
                <Chip
                  label={s.personChips.gift}
                  icon="Gift"
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onSort(activeIds, { kind: 'person', action: 'gift', label: s.personChips.gift });
                  }}
                />
                {group.direction === 'out' ? (
                  <Chip
                    label={s.personChips.family}
                    icon="Users"
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      onSort(activeIds, { kind: 'person', action: 'family', label: s.personChips.family });
                    }}
                  />
                ) : null}
              </>
            ) : (
              <>
                {primaryChoice && primaryLabel ? (
                  <Chip
                    state="suggested"
                    icon={toIconName(group.suggested?.icon)}
                    label={primaryLabel}
                    onPress={acceptPrimary}
                  />
                ) : null}
                {group.alternatives.slice(0, primaryChoice ? CATEGORY_CHIPS - 1 : CATEGORY_CHIPS).map((alt) => (
                  <Chip
                    key={alt.id}
                    label={alt.name}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      onSort(activeIds, { kind: 'category', categoryId: alt.id, categoryName: alt.name });
                    }}
                  />
                ))}
              </>
            )}
            <Chip label={s.more} onPress={() => onOpenMore(activeIds)} />
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative' },
  swipeBg: { flexDirection: 'row', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  splitToggle: { flexDirection: 'row', alignItems: 'center' },
  splitRow: { flexDirection: 'row', alignItems: 'center' },
  checkbox: { alignItems: 'center', justifyContent: 'center' },
});
