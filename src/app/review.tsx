import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  leaveOlderUnsorted,
  nameReviewBatch,
  sortReviewBatch,
  undoReviewBatch,
  type BatchChoice,
  type UndoSnapshot,
} from '@/db/mutations';
import { TextFieldSheetBody } from '@/features/payment/NoteSheet';
import { CategoryPicker } from '@/features/quick-add/CategoryPicker';
import { createReviewSession, updateReviewSession, type ReviewSession } from '@/features/review/keys';
import { recordQueueClearedMetric } from '@/features/review/metrics';
import { ProgressRing } from '@/features/review/ProgressRing';
import { ReviewGroupCard } from '@/features/review/ReviewGroupCard';
import { useReviewQueue, type ReviewGroup } from '@/features/review/useReviewQueue';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar } from '@/features/timeline/TopBar';
import { TransactionRow } from '@/features/timeline/TransactionRow';
import { useTimelineRows } from '@/features/timeline/queries';
import { possibleDuplicates } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { updateSettings, useSettings } from '@/lib/settings';
import { Button, EmptyState, Icon, ListGroup, SectionLabel, SegmentedControl, Sheet, Text, useTheme, type SheetRef } from '@/ui';

const UNDO_TIMEOUT_MS = 5200;

type SheetState =
  | { kind: 'category'; group: ReviewGroup; paymentIds: readonly string[] }
  | { kind: 'name'; paymentIds: readonly string[] }
  | null;

type ReviewTab = 'queue' | 'auto';

export default function ReviewScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const settings = useSettings();
  const masked = settings.hideAmountsOnOpen;

  const [tab, setTab] = useState<ReviewTab>(params.tab === 'auto' ? 'auto' : 'queue');
  const queue = useReviewQueue();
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
  const loading = queue.loading || rowsLoading;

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

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" title={s.title} />

      <ScrollView
        contentContainerStyle={{
          padding: t.spacing.md,
          paddingBottom: inset.bottom + t.spacing.xxxl + (undoState ? 72 : 0),
          gap: t.spacing.md,
        }}>
        {queue.autoSortedCount > 0 ? (
          <SegmentedControl<ReviewTab>
            options={[
              { value: 'queue', label: `${s.title} (${queue.totalPayments})` },
              { value: 'auto', label: `${s.autoTitle} (${queue.autoSortedCount})` },
            ]}
            value={tab}
            onChange={setTab}
          />
        ) : null}

        {loading ? (
          <TimelineSkeleton />
        ) : error ? (
          <Text variant="bodyRead" color="danger">
            {strings.captureImport.failed}
          </Text>
        ) : tab === 'auto' ? (
          autoSortedRows.length === 0 ? (
            <EmptyState icon="Check" title={s.empty} text={s.emptyText} />
          ) : (
            <View style={{ gap: t.spacing.sm }}>
              <Text variant="bodyRead" color="inkMuted">
                {s.autoHint}
              </Text>
              <ListGroup>
                {autoSortedRows.map((item) => (
                  <TransactionRow
                    key={item.id}
                    row={item}
                    masked={masked}
                    showDate
                    onPress={() => router.push({ pathname: '/payment/[id]', params: { id: item.id } })}
                  />
                ))}
              </ListGroup>
            </View>
          )
        ) : queue.totalPayments === 0 && duplicateRows.length === 0 ? (
          <EmptyState icon="Check" title={s.empty} text={s.emptyText} />
        ) : (
          <>
            {queue.totalPayments > 0 ? (
              <View
                style={[
                  styles.progressCard,
                  {
                    backgroundColor: t.colors.surfaceRaised,
                    borderRadius: t.radius.xl,
                    padding: t.spacing.md,
                    gap: t.spacing.md,
                    borderWidth: t.size.hairline,
                    borderColor: t.colors.line,
                  },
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
            ) : null}

            {duplicateRows.length > 0 ? (
              <View style={{ gap: t.spacing.xs }}>
                <SectionLabel>{strings.bell.duplicates}</SectionLabel>
                <Text variant="meta" color="inkMuted">
                  {strings.summary.duplicatesText}
                </Text>
                <ListGroup>
                  {duplicateRows.map((item) => (
                    <TransactionRow
                      key={item.id}
                      row={item}
                      masked={masked}
                      showDate
                      onPress={() => router.push({ pathname: '/payment/[id]', params: { id: item.id } })}
                    />
                  ))}
                </ListGroup>
              </View>
            ) : null}

            {queue.mediumGroups.length > 0 ? (
              <View style={{ gap: t.spacing.sm }}>
                <SectionLabel>{s.batchesHeading}</SectionLabel>
                {showSwipeHint ? (
                  <View style={[styles.hint, { gap: t.spacing.xs, paddingHorizontal: t.spacing.xxs }]}>
                    <Icon name="ArrowRight" size={16} color="brandText" />
                    <Text variant="meta" color="inkMuted" style={styles.flex}>
                      {s.swipeHint}
                    </Text>
                  </View>
                ) : null}
                {queue.mediumGroups.map((group) => (
                  <ReviewGroupCard
                    key={group.key}
                    group={group}
                    rowsById={rowsById}
                    masked={masked}
                    onSort={(ids, choice) => handleSortGroup(group, ids, choice)}
                    onOpenMore={(ids) => openSheet({ kind: 'category', group, paymentIds: ids })}
                    onOpenName={(ids) => openSheet({ kind: 'name', paymentIds: ids })}
                    onSwiped={handleSwiped}
                  />
                ))}
              </View>
            ) : null}

            {queue.lowGroups.length > 0 ? (
              <View style={{ gap: t.spacing.xs }}>
                <SectionLabel>{s.singlesHeading}</SectionLabel>
                <ListGroup>
                  {queue.lowGroups.map((group) => {
                    const firstId = group.paymentIds[0];
                    const item = firstId ? rowsById.get(firstId) : undefined;
                    if (!item) return null;
                    return (
                      <TransactionRow
                        key={group.key}
                        row={item}
                        masked={masked}
                        showDate
                        onPress={() => router.push({ pathname: '/payment/[id]', params: { id: item.id } })}
                      />
                    );
                  })}
                </ListGroup>
              </View>
            ) : null}

            {/* Last, so skipping never looks like the recommended choice. */}
            {queue.olderCount > 0 ? (
              <View
                style={{
                  backgroundColor: t.colors.surfaceRaised,
                  borderRadius: t.radius.lg,
                  padding: t.spacing.md,
                  gap: t.spacing.xs,
                  borderWidth: t.size.hairline,
                  borderColor: t.colors.line,
                }}>
                <Button fullWidth variant="secondary" size="md" icon="Clock" label={s.olderAction(queue.olderCount)} onPress={handleClearOlder} />
                <Text variant="micro" color="inkSubtle">
                  {s.olderNote}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {undoState ? (
        <View
          style={[
            styles.snackbarWrap,
            { bottom: inset.bottom + t.spacing.md, left: t.spacing.md, right: t.spacing.md },
          ]}>
          <View
            style={[
              styles.snackbar,
              {
                backgroundColor: t.colors.ink,
                borderRadius: t.radius.full,
                paddingLeft: t.spacing.lg,
                paddingRight: t.spacing.xs,
                minHeight: t.size.touch,
                gap: t.spacing.sm,
              },
              t.shadow.shadowFloat,
            ]}>
            <Text variant="body" color="surfaceRaised" numberOfLines={1} style={styles.flex}>
              {undoState.message}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.undo}
              onPress={handleUndo}
              style={[
                styles.undoBtn,
                { minHeight: t.size.touch, paddingHorizontal: t.spacing.md, borderRadius: t.radius.full },
              ]}>
              <Text variant="label" color="surfaceRaised">
                {s.undo}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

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
  hint: { flexDirection: 'row', alignItems: 'center' },
  progressCard: { flexDirection: 'row', alignItems: 'center' },
  snackbarWrap: { position: 'absolute' },
  snackbar: { flexDirection: 'row', alignItems: 'center' },
  undoBtn: { alignItems: 'center', justifyContent: 'center' },
});
