import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { createReviewSession, updateReviewSession, type ReviewSession } from '@/features/review/keys';
import { ProgressRing } from '@/features/review/ProgressRing';
import type { ReviewGroup } from '@/features/review/useReviewQueue';
import { t as strings } from '@/i18n/en';
import { Icon, PressableScale, Text, useTheme } from '@/ui';

/**
 * Calm, non-guilt sort bar on the timeline:
 * - Fixed-denominator progress ring (never moves backwards when new SMS arrive).
 * - "Sort N payments · about 1 min" + top batch preview or "Top 5 groups clear 70%".
 * - Brief "All sorted" celebration when the queue hits 0, then hides.
 */
export function SortBanner({
  remainingIds,
  totalPayments,
  estimate,
  topGroup,
  coverage,
}: {
  remainingIds: readonly string[];
  totalPayments: number;
  estimate: string;
  topGroup: ReviewGroup | null;
  coverage: { topCount: number; percent: number } | null;
}) {
  const t = useTheme();
  const s = strings.review;
  const sessionRef = useRef<ReviewSession | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  if (totalPayments > 0 && (!sessionRef.current || sessionRef.current.denominator === 0)) {
    sessionRef.current = createReviewSession(remainingIds);
  }

  const progressState = sessionRef.current
    ? updateReviewSession(sessionRef.current, remainingIds)
    : { session: null, cleared: 0, denominator: 0, progress: 0, done: totalPayments === 0 };
  if (progressState.session) sessionRef.current = progressState.session;

  const hadSession = (sessionRef.current?.denominator ?? 0) > 0;
  useEffect(() => {
    if (hadSession && totalPayments === 0) {
      setCelebrating(true);
      const timer = setTimeout(() => {
        setCelebrating(false);
        sessionRef.current = null;
      }, 2400);
      return () => clearTimeout(timer);
    }
  }, [hadSession, totalPayments]);

  if (totalPayments === 0 && !celebrating) return null;

  const subtitle =
    coverage && coverage.percent >= 50
      ? s.topGroupsClear(coverage.topCount, coverage.percent)
      : topGroup && topGroup.suggested
        ? s.groupPreview(topGroup.title, topGroup.count, topGroup.suggested.name)
        : null;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={celebrating ? s.allSorted : s.sortTitle(totalPayments, estimate)}
      onPress={() => router.push('/review')}
      style={[
        styles.card,
        {
          backgroundColor: t.colors.surfaceRaised,
          borderRadius: t.radius.lg,
          borderWidth: t.size.hairline,
          borderColor: t.colors.line,
          paddingVertical: t.spacing.sm,
          paddingHorizontal: t.spacing.md,
          gap: t.spacing.sm,
        },
      ]}>
      <ProgressRing progress={progressState.progress} size={34} done={celebrating} />
      <View style={[styles.flex, { gap: t.size.gap.hair }]}>
        <Text variant="body" color={celebrating ? 'moneyIn' : 'ink'} numberOfLines={1}>
          {celebrating ? s.allSorted : s.sortTitle(totalPayments, estimate)}
        </Text>
        {!celebrating && subtitle ? (
          <Text variant="meta" color="inkMuted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {!celebrating ? <Icon name="ChevronRight" size={18} color="inkSubtle" /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
