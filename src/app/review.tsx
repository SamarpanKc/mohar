import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  leaveOlderUnsorted,
  nameReviewBatch,
  sortReviewBatch,
  undoReviewBatch,
  type BatchChoice,
  type UndoSnapshot,
} from '@/db/mutations';
import { ShowAmounts } from '@/features/navigation/ShowAmounts';
import { useSlideDone } from '@/features/navigation/useSlideDone';
import { TextFieldSheetBody } from '@/features/payment/NoteSheet';
import { CategoryPicker } from '@/features/quick-add/CategoryPicker';
import { createReviewSession, updateReviewSession, type ReviewSession } from '@/features/review/keys';
import { recordQueueClearedMetric } from '@/features/review/metrics';
import { ProgressRing } from '@/features/review/ProgressRing';
import { ReviewGroupCard } from '@/features/review/ReviewGroupCard';
import { UndoBar } from '@/features/review/UndoBar';
import { useReviewQueue, type ReviewGroup } from '@/features/review/useReviewQueue';
import { Divider } from '@/features/timeline/DayCard';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar } from '@/features/timeline/TopBar';
import { TransactionRow } from '@/features/timeline/TransactionRow';
import { useTimelineRows, type TimelineRow } from '@/features/timeline/queries';
import { possibleDuplicates } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { updateSettings, useSettings } from '@/lib/settings';
import { useNow } from '@/lib/useNow';
import { Button, EmptyState, Icon, SectionLabel, SegmentedControl, Sheet, Text, useTheme, type SheetRef } from '@/ui';

const UNDO_TIMEOUT_MS = 5200;

type SheetState =
  | { kind: 'category'; group: ReviewGroup; paymentIds: readonly string[] }
  | { kind: 'name'; paymentIds: readonly string[] }
  | null;

type ReviewTab = 'queue' | 'auto';

/** Space above an item. */
type Gap = 'none' | 'xs' | 'sm' | 'md';
type Item = { key: string; gap: Gap } & (
  | { type: 'error' | 'empty' | 'hint' | 'progress' | 'older' }
  | { type: 'label'; text: string }
  | { type: 'note'; text: string; large?: boolean }
  | { type: 'group'; group: ReviewGroup }
  | { type: 'row'; row: TimelineRow; first: boolean; last: boolean }
);

export default function ReviewScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const settings = useSettings();
  const masked = useAmountsHidden();
  const slideDone = useSlideDone();

  const [tab, setTab] = useState<ReviewTab>(params.tab === 'auto' ? 'auto' : 'queue');
  const queue = useReviewQueue(useNow());
  const { rows, loading: rowsLoading, error } = useTimelineRows();

  const openedAtRef = useRef(Date.now());
  const hadQueueRef = useRef(false);
  const sessionRef = useRef<ReviewSession | null>(null);
  if (queue.totalPayments > 0 && (!sessionRef.current || sessionRef.current.denominator === 0)) {
    sessionRef.current = createReviewSession(queue.allIds);
    hadQueueRef.current = true;
  }
  const progressState = sessionRef.current
    ? updateReviewSession(sessionRef.current, queue.allIds)
    : { session: null, cleared: 0, denominator: 0, progress: queue.totalPayments === 0 ? 1 : 0, done: queue.totalPayments === 0 };
  if (progressState.session) sessionRef.current = progressState.session;

  useEffect(() => {
    if (hadQueueRef.current && !queue.loading && queue.totalPayments === 0) {
      hadQueueRef.current = false;
      recordQueueClearedMetric(Date.now() - openedAtRef.current);
    }
  }, [queue.loading, queue.totalPayments]);

  const [undoState, setUndoState] = useState<{ snapshot: UndoSnapshot; message: string } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showUndo = (snapshot: UndoSnapshot, message: string) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoState({ snapshot, message });
    undoTimerRef.current = setTimeout(() => setUndoState(null), UNDO_TIMEOUT_MS);
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleUndo = () => {
    if (!undoState) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    undoReviewBatch(undoState.snapshot);
    setUndoState(null);
  };

  const sheetRef = useRef<SheetRef>(null);
  const [sheetState, setSheetState] = useState<SheetState>(null);
  const openSheet = (next: Exclude<SheetState, null>) => {
    setSheetState(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const closeSheet = () => sheetRef.current?.close();

  const rowsById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const duplicates = useMemo(() => possibleDuplicates(rows), [rows]);
  const duplicateRows = useMemo(() => rows.filter((r) => duplicates.ids.has(r.id)), [duplicates.ids, rows]);
  const autoSortedRows = useMemo(() => rows.filter((r) => r.autoSorted && !r.needsReview), [rows]);

  const s = strings.review;
  const loading = queue.loading || rowsLoading || !slideDone;

  const handleSortGroup = (group: ReviewGroup, paymentIds: readonly string[], choice: BatchChoice) => {
    const snap = sortReviewBatch({
      paymentIds,
      choice,
      partyId: group.partyId,
      ruleKey: group.ruleKey,
      teach: paymentIds.length === group.paymentIds.length,
    });
    if (snap) showUndo(snap, s.sortedToast(snap.count, snap.targetLabel));
  };

  // Only cards with a highlighted suggestion can be swiped, so the hint needs one on screen.
  const showSwipeHint = !settings.reviewSwipeLearned && queue.mediumGroups.some((g) => g.suggested || g.partyKind === 'person');
  const handleSwiped = () => {
    if (!settings.reviewSwipeLearned) void updateSettings({ reviewSwipeLearned: true });
  };

  const handleClearOlder = () => {
    const cutoff = new Date(Date.now() - 30 * 86_400_000);
    const snap = leaveOlderUnsorted(cutoff, s.unsortedTag);
    if (snap) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      showUndo(snap, s.leftUnsortedToast(snap.count));
    }
  };

  const items: Item[] = [];
  const addRows = (rowsToAdd: readonly TimelineRow[], prefix: string, gap: Gap) =>
    rowsToAdd.forEach((row, i) =>
      items.push({ type: 'row', key: `${prefix}-${row.id}`, gap: i === 0 ? gap : 'none', row, first: i === 0, last: i === rowsToAdd.length - 1 }));
  if (error) {
    items.push({ type: 'error', key: 'error', gap: 'md' });
  } else if (tab === 'auto') {
    if (autoSortedRows.length === 0) items.push({ type: 'empty', key: 'empty', gap: 'md' });
    else items.push({ type: 'note', key: 'auto-note', gap: 'md', text: s.autoHint, large: true });
    addRows(autoSortedRows, 'auto', 'sm');
  } else if (queue.totalPayments === 0 && duplicateRows.length === 0) {
    items.push({ type: 'empty', key: 'empty', gap: 'md' });
  } else {
    if (queue.totalPayments > 0) items.push({ type: 'progress', key: 'progress', gap: 'md' });
    if (duplicateRows.length > 0) {
      items.push({ type: 'label', key: 'duplicates', gap: 'md', text: strings.bell.duplicates });
      items.push({ type: 'note', key: 'duplicates-note', gap: 'xs', text: strings.summary.duplicatesText });
      addRows(duplicateRows, 'duplicate', 'xs');
    }
    if (queue.mediumGroups.length > 0) {
      items.push({ type: 'label', key: 'batches', gap: 'md', text: s.batchesHeading });
      if (showSwipeHint) items.push({ type: 'hint', key: 'hint', gap: 'sm' });
      for (const group of queue.mediumGroups) items.push({ type: 'group', key: `group-${group.key}`, gap: 'sm', group });
    }
    const singles = queue.lowGroups
      .map((group) => rowsById.get(group.paymentIds[0] ?? ''))
      .filter((row): row is TimelineRow => Boolean(row));
    if (singles.length > 0) items.push({ type: 'label', key: 'singles', gap: 'md', text: s.singlesHeading });
    addRows(singles, 'single', 'xs');
    // Last, so skipping never looks like the recommended choice.
    if (queue.olderCount > 0) items.push({ type: 'older', key: 'older', gap: 'md' });
  }

  const renderItem = (item: Item) => {
    switch (item.type) {
      case 'error':
        return (
          <Text variant="bodyRead" color="danger">
            {strings.captureImport.failed}
          </Text>
        );
      case 'empty':
        return <EmptyState icon="Check" title={s.empty} text={s.emptyText} />;
      case 'label':
        return <SectionLabel>{item.text}</SectionLabel>;
      case 'note':
        return (
          <Text variant={item.large ? 'bodyRead' : 'meta'} color="inkMuted">
            {item.text}
          </Text>
        );
      case 'hint':
        return (
          <View style={[styles.hint, { gap: t.spacing.xs, paddingHorizontal: t.spacing.xxs }]}>
            <Icon name="ArrowRight" size={16} color="brandText" />
            <Text variant="meta" color="inkMuted" style={styles.flex}>
              {s.swipeHint}
            </Text>
          </View>
        );
      case 'progress':
        return (
          <View
            style={[
              styles.progressCard,
              { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, padding: t.spacing.md, gap: t.spacing.md },
            ]}>
            <ProgressRing progress={progressState.progress} size={44} strokeWidth={4} />
            <View style={[styles.flex, { gap: t.size.gap.hair }]}>
              <Text variant="titleSection">{s.sortTitle(queue.totalPayments, queue.estimate)}</Text>
              {queue.coverage && queue.coverage.percent >= 50 ? (
                <Text variant="meta" color="inkMuted">
                  {s.topGroupsClear(queue.coverage.topCount, queue.coverage.percent)}
                </Text>
              ) : null}
            </View>
          </View>
        );
      case 'group':
        return (
          <ReviewGroupCard
            group={item.group}
            rowsById={rowsById}
            masked={masked}
            onSort={(ids, choice) => handleSortGroup(item.group, ids, choice)}
            onOpenMore={(ids) => openSheet({ kind: 'category', group: item.group, paymentIds: ids })}
            onOpenName={(ids) => openSheet({ kind: 'name', paymentIds: ids })}
            onSwiped={handleSwiped}
          />
        );
      case 'row':
        // Each row draws its slice of one rounded card, so a long list stays light.
        return (
          <View
            style={[
              styles.slice,
              { backgroundColor: t.colors.surfaceRaised },
              item.first ? { borderTopLeftRadius: t.radius.xl, borderTopRightRadius: t.radius.xl, paddingTop: t.spacing.xxs } : null,
              item.last ? { borderBottomLeftRadius: t.radius.xl, borderBottomRightRadius: t.radius.xl, paddingBottom: t.spacing.xxs } : null,
            ]}>
            {item.first ? null : <Divider />}
            <TransactionRow
              row={item.row}
              masked={masked}
              showDate
              onPress={() => router.push({ pathname: '/payment/[id]', params: { id: item.row.id } })}
            />
          </View>
        );
      case 'older':
        return (
          <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xs }}>
            <Button fullWidth variant="secondary" size="md" icon="Clock" label={s.olderAction(queue.olderCount)} onPress={handleClearOlder} />
            <Text variant="micro" color="inkSubtle">
              {s.olderNote}
            </Text>
          </View>
        );
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" title={s.title} action={masked ? <ShowAmounts /> : undefined} />

      {loading ? (
        <View style={{ padding: t.spacing.md }}>
          <TimelineSkeleton />
        </View>
      ) : (
        <FlashList<Item>
          data={items}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
          renderItem={({ item }) => <View style={{ paddingTop: item.gap === 'none' ? 0 : t.spacing[item.gap] }}>{renderItem(item)}</View>}
          ListHeaderComponent={
            queue.autoSortedCount > 0 ? (
              <SegmentedControl<ReviewTab>
                options={[
                  { value: 'queue', label: `${s.title} (${queue.totalPayments})` },
                  { value: 'auto', label: `${s.autoTitle} (${queue.autoSortedCount})` },
                ]}
                value={tab}
                onChange={setTab}
              />
            ) : null
          }
          // A sorted card leaves and the rest move up, instead of the list holding its place.
          maintainVisibleContentPosition={{ disabled: true }}
          contentContainerStyle={{
            paddingHorizontal: t.spacing.md,
            paddingTop: t.spacing.xxs,
            paddingBottom: inset.bottom + t.spacing.xxxl + (undoState ? 72 : 0),
          }}
        />
      )}

      <UndoBar message={undoState?.message ?? null} onUndo={handleUndo} />

      <Sheet
        ref={sheetRef}
        index={-1}
        scroll
        keyboard={sheetState?.kind === 'name'}
        onClose={() => setSheetState(null)}>
        {sheetState?.kind === 'category' ? (
          <CategoryPicker
            categories={queue.allCategories.filter((c) => c.direction === sheetState.group.direction)}
            selectedId={sheetState.group.suggested?.id ?? null}
            onClose={closeSheet}
            onPick={(c) => {
              handleSortGroup(sheetState.group, sheetState.paymentIds, {
                kind: 'category',
                categoryId: c.id,
                categoryName: c.name,
              });
              closeSheet();
            }}
          />
        ) : sheetState?.kind === 'name' ? (
          <TextFieldSheetBody
            title={s.nameTitle(sheetState.paymentIds.length)}
            initial=""
            placeholder={strings.payment.payeePlaceholder}
            onClose={closeSheet}
            onSave={(value) => {
              const snap = nameReviewBatch(sheetState.paymentIds, value);
              if (snap) showUndo(snap, s.namedToast(snap.count, snap.targetLabel));
              closeSheet();
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  slice: { overflow: 'hidden' },
  hint: { flexDirection: 'row', alignItems: 'center' },
  progressCard: { flexDirection: 'row', alignItems: 'center' },
});
