import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MonthPicker } from '@/features/month/MonthPicker';
import { useReviewQueue } from '@/features/review/useReviewQueue';
import { statsFromRows } from '@/features/reminder/dayStats';
import { tonightLine } from '@/features/reminder/reminder';
import { BellSheet } from '@/features/timeline/BellSheet';
import { CaptureOffBanner } from '@/features/timeline/CaptureOffBanner';
import { DayCard } from '@/features/timeline/DayCard';
import { DayHeader } from '@/features/timeline/DayHeader';
import {
  spendStreak,
  thinDataPrompts,
  timelineInsight,
  weeklyStory,
  type SpendStreak,
  type TimelineInsight,
} from '@/features/timeline/insights';
import { MonthSummary } from '@/features/timeline/MonthSummary';
import { monthPace } from '@/features/timeline/pace';
import { useTimelineRows } from '@/features/timeline/queries';
import { buildFeed, inRange, monthSummary, possibleDuplicates, type FeedItem } from '@/features/timeline/selectors';
import { budgetWeek } from '@/features/timeline/budgetWeek';
import { limitSuggestions, safeToSpend } from '@/features/timeline/safeToSpend';
import { SafeToSpendCard, SafeToSpendSetup } from '@/features/timeline/SafeToSpendCard';
import { SafeToSpendSheet } from '@/features/timeline/SafeToSpendSheet';
import { PullToSearch } from '@/features/timeline/PullToSearch';
import { SortBanner } from '@/features/timeline/SortBanner';
import { ThinDataPrompts } from '@/features/timeline/ThinDataPrompts';
import { TimelineEmpty } from '@/features/timeline/TimelineEmpty';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar, useTopBarHeight } from '@/features/timeline/TopBar';
import { WeeklyStorySheet } from '@/features/timeline/WeeklyStorySheet';
import { skipsSms } from '@/features/about/answers';
import { useAccounts } from '@/features/accounts/useAccounts';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { setAmountsHidden, useAmountsHidden } from '@/lib/hideAmounts';
import { currentCurrency, formatMoney, maskedMoney } from '@/lib/money';
import { updateSettings, useSettings } from '@/lib/settings';
import { reminderShownAt } from '@/lib/smsReader';
import { useNow } from '@/lib/useNow';
import { BlurSource, Nudge, Sheet, useTheme, type IconName, type SheetRef } from '@/ui';
import { TopLight } from '@/ui/TopLight';

function formatInsightLine(insight: TimelineInsight): string {
  const s = strings.timeline;
  const amount = formatMoney(insight.total);
  if (insight.percentChange === null) return s.insightTop(insight.category, amount);
  if (insight.percentChange <= -5) return s.insightLess(insight.category, amount, Math.abs(insight.percentChange), insight.previousMonthName);
  if (insight.percentChange >= 5) return s.insightMore(insight.category, amount, insight.percentChange, insight.previousMonthName);
  return s.insightSame(insight.category, amount, insight.previousMonthName);
}

function streakInfo(streak: SpendStreak): { label: string; icon: IconName; positive: boolean } {
  const s = strings.timeline;
  if (streak.kind === 'noSpendStreak') return { label: s.noSpendStreak(streak.days), icon: 'Sparkles', positive: true };
  if (streak.kind === 'noSpendToday') return { label: s.noSpendToday, icon: 'Check', positive: true };
  if (streak.kind === 'noSpendWeek') return { label: s.noSpendWeek(streak.days), icon: 'Check', positive: false };
  return { label: s.trackingStreak(streak.days), icon: 'Activity', positive: false };
}

/** Screen 06 Timeline (states in Screen 07). Reads only from local SQLite. */
export default function TimelineScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const topBarHeight = useTopBarHeight();
  // Read on the UI thread, so the bar's fade keeps up with the finger even while JS is busy.
  const listRef = useAnimatedRef<FlashListRef<FeedItem>>();
  const scroll = useScrollOffset(listRef);
  const blurSource = useRef<ComponentRef<typeof View>>(null);
  const { rows, loading } = useTimelineRows();
  const settings = useSettings();
  const hideAmounts = useAmountsHidden();
  const [monthOffset, setMonthOffset] = useState(0);

  const now = useNow();
  const month = monthRange(now, monthOffset);
  const summary = monthSummary(rows, month);
  const previousMonth = monthRange(now, monthOffset - 1);
  const pace = monthPace(rows, month, previousMonth, now);
  const { accounts, loading: accountsLoading } = useAccounts(month);
  const totalAvailable = accounts.reduce((sum, a) => sum + a.balance, 0);
  const hasConfirmedBalance = accounts.some((a) => a.source.kind !== 'sum');
  // Unanchored spending subtracts from 0; never show a fake negative available balance.
  const available = hasConfirmedBalance && totalAvailable >= 0 ? totalAvailable : null;
  // Safe to spend is about today, so it shows on the current month only.
  const major = 10 ** currentCurrency().exponent;
  const safeWith = (limit: number) => safeToSpend({
    limit,
    spent: summary.spent,
    spentToday: pace.days[pace.days.length - 1]?.spent ?? 0,
    daysLeft: pace.totalDays - pace.days.length + 1,
    totalDays: pace.totalDays,
    available,
    major,
  });
  const safe = monthOffset === 0 && settings.monthlyLimit > 0 ? safeWith(settings.monthlyLimit) : null;
  const week = safe && !loading ? budgetWeek({ rows, limit: settings.monthlyLimit, now, major, monthOf: (date) => monthRange(date) }) : null;
  const offerLimit = monthOffset === 0 && !loading && rows.length > 0 && settings.monthlyLimit === 0 && !settings.limitOfferDismissed;
  const duplicates = possibleDuplicates(rows);
  const visibleRows = monthOffset === 0 ? rows : rows.filter((r) => inRange(r.occurredAt, month));
  const feed = loading ? [] : buildFeed(visibleRows, now);
  const reviewQueue = useReviewQueue(now);
  const reviewCount = reviewQueue.totalPayments;
  const masked = hideAmounts || loading || accountsLoading;
  // The bell is always about now, whichever month is open.
  const insight = masked ? null : timelineInsight(rows, monthRange(now), monthRange(now, -1));
  const story = masked ? null : weeklyStory(rows, now);
  const streak = masked ? null : spendStreak(rows, now);
  const prompts = masked || monthOffset !== 0 ? [] : thinDataPrompts(rows, accounts);

  // The bell: tonight's line and what is waiting. A reminder shown since you last opened it adds 1 until seen.
  const bellRef = useRef<SheetRef>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const storyRef = useRef<SheetRef>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const limitRef = useRef<SheetRef>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const monthPickerRef = useRef<SheetRef>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [shownAt, setShownAt] = useState(0);
  const params = useLocalSearchParams<{ bell?: string; limit?: string }>();
  const openBell = () => {
    setBellOpen(true);
    void updateSettings({ bellSeenAt: Date.now() });
    requestAnimationFrame(() => bellRef.current?.snapToIndex(0));
  };
  const openStory = () => {
    setStoryOpen(true);
    requestAnimationFrame(() => storyRef.current?.snapToIndex(0));
  };
  const openLimit = () => {
    setLimitOpen(true);
    requestAnimationFrame(() => limitRef.current?.snapToIndex(0));
  };
  const openMonthPicker = () => {
    setMonthPickerOpen(true);
    requestAnimationFrame(() => monthPickerRef.current?.snapToIndex(0));
  };
  useEffect(() => {
    const read = () => { void reminderShownAt().then(setShownAt); };
    read();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') read(); });
    return () => sub.remove();
  }, []);
  // Tapping the evening reminder opens Mohar here with ?bell=1.
  useEffect(() => {
    if (params.bell !== '1') return;
    router.setParams({ bell: undefined });
    openBell();
  }, [params.bell]);
  // Settings › Monthly limit opens it here, next to the spending it is about.
  useEffect(() => {
    if (params.limit !== '1') return;
    router.setParams({ limit: undefined });
    setMonthOffset(0);
    openLimit();
  }, [params.limit]);
  const tonight = tonightLine(statsFromRows(rows, reviewCount, now), now, masked);
  const bellCount = duplicates.count + (shownAt > settings.bellSeenAt ? 1 : 0);
  // With nothing else to say, the nudge follows what you told Mohar to help with.
  const g = strings.goalNudge;
  const goalNudge = masked ? null
    : settings.goal === 'save' && summary.spent > 0 ? <Nudge tone="brand" icon="ChartColumn" title={g.save(formatMoney(summary.spent))} text={g.saveText} onPress={() => router.push('/(tabs)/month')} />
    : settings.goal === 'split' ? <Nudge tone="brand" icon="Users" title={g.split} text={g.splitText} onPress={() => router.push('/(tabs)/people')} />
    : settings.goal === 'shop' && summary.received > 0 ? <Nudge tone="brand" icon="ArrowDownLeft" title={g.shop(formatMoney(summary.received))} text={g.shopText} onPress={() => router.push('/(tabs)/month')} />
    : null;

  const header = (
    <View style={{ gap: t.spacing.smd, paddingTop: t.spacing.smd }}>
      <MonthSummary
        {...summary}
        heading={monthOffset === 0 ? strings.summary.spentSoFar : strings.summary.spentIn(month.name)}
        available={available}
        masked={masked}
        pace={pace}
        isCurrentMonth={monthOffset === 0}
        previousMonthName={previousMonth.name}
        onToggleMasked={() => setAmountsHidden(!hideAmounts)}
        onSetBalances={() => router.push('/(tabs)/accounts')}
        canGoPrevious={monthOffset > -11}
        canGoNext={monthOffset < 0}
        onPreviousMonth={() => setMonthOffset((o) => Math.max(-11, o - 1))}
        onNextMonth={() => setMonthOffset((o) => Math.min(0, o + 1))}
      />
      {safe ? (
        <SafeToSpendCard safe={safe} week={week} masked={masked} onPress={openLimit} />
      ) : offerLimit ? (
        <SafeToSpendSetup onSet={openLimit} onLater={() => void updateSettings({ limitOfferDismissed: true })} />
      ) : null}
      {/* One banner at a time: likely double counts, then sorting, then capture or your goal. The rest is behind the bell. */}
      {duplicates.count > 0 ? (
        <Nudge
          tone="attention"
          icon="TriangleAlert"
          title={strings.summary.duplicates(duplicates.count, masked ? maskedMoney() : formatMoney(duplicates.extra))}
          text={strings.summary.duplicatesText}
          actionLabel={strings.review.action}
          onPress={() => router.push('/review')}
        />
      ) : (
        <>
          {!masked ? (
            <SortBanner
              remainingIds={reviewQueue.allIds}
              totalPayments={reviewQueue.totalPayments}
              estimate={reviewQueue.estimate}
              topGroup={reviewQueue.groups[0] ?? null}
              coverage={reviewQueue.coverage}
            />
          ) : null}
          {reviewQueue.totalPayments === 0 ? (
            <CaptureOffBanner wantsSms={!skipsSms(settings.moneyKinds) || settings.moneyKinds.length === 0} payments={rows.length} fallback={goalNudge} />
          ) : null}
        </>
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <PullToSearch
        scroll={scroll}
        blurSource={blurSource}
        topBarHeight={topBarHeight}
        rows={rows}
        masked={masked}
        topBar={(openSearch) => (
          <TopBar
            variant="tab"
            monthLabel={month.label}
            onMonthPress={openMonthPicker}
            onSearchPress={openSearch}
            onBellPress={openBell}
            unreadCount={bellCount}
            scroll={scroll}
            blurSource={blurSource}
          />
        )}>
        <BlurSource source={blurSource}>
          <TopLight scroll={scroll} />
          <FlashList<FeedItem>
            ref={listRef}
            data={feed}
            keyExtractor={(item) => item.key}
            getItemType={(item) => item.type}
            extraData={masked}
            ListHeaderComponent={header}
            ListFooterComponent={
              <View>
                <ThinDataPrompts prompts={prompts} />
                <View style={{ height: t.size.feedBottomPadding + insets.bottom }} />
              </View>
            }
            ListEmptyComponent={
              loading ? (
                <TimelineSkeleton />
              ) : (
                <View style={{ paddingTop: t.spacing.smd }}>
                  <TimelineEmpty />
                </View>
              )
            }
            renderItem={({ item }) =>
              item.type === 'header' ? (
                <DayHeader label={item.label} spent={item.spent} count={item.count} masked={masked} />
              ) : (
                <DayCard rows={item.rows} masked={masked} plain />
              )
            }
            contentContainerStyle={{
              paddingTop: topBarHeight,
              paddingHorizontal: t.spacing.md,
            }}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
          />
        </BlurSource>
      </PullToSearch>
      <Sheet ref={bellRef} index={-1} scroll onClose={() => setBellOpen(false)}>
        {bellOpen ? (
          <BellSheet
            line={tonight}
            needsLook={reviewCount}
            duplicates={duplicates.count}
            autoSorted={reviewQueue.autoSortedCount}
            insight={insight ? formatInsightLine(insight) : null}
            lastWeek={story ? formatMoney(story.spent) : null}
            onLastWeek={openStory}
            streak={streak ? streakInfo(streak) : null}
            onClose={() => bellRef.current?.close()}
          />
        ) : null}
      </Sheet>
      <Sheet ref={storyRef} index={-1} onClose={() => setStoryOpen(false)}>
        {storyOpen && story ? (
          <WeeklyStorySheet story={story} onClose={() => storyRef.current?.close()} />
        ) : null}
      </Sheet>
      <Sheet ref={limitRef} index={-1} scroll onClose={() => setLimitOpen(false)}>
        {limitOpen && monthOffset === 0 ? (
          <SafeToSpendSheet
            safe={safe}
            preview={safeWith}
            suggestions={limitSuggestions({
              lastMonthSpent: pace.change === null ? null : monthSummary(rows, previousMonth).spent,
              average: pace.average,
              daysSoFar: pace.days.length,
              totalDays: pace.totalDays,
              major,
            })}
            previousMonthName={previousMonth.name}
            masked={masked}
            onSave={(limit) => {
              // Turning it off is a choice too: don't offer it again.
              void updateSettings({ monthlyLimit: limit, limitOfferDismissed: true });
              limitRef.current?.close();
            }}
            onClose={() => limitRef.current?.close()}
          />
        ) : null}
      </Sheet>
      <Sheet ref={monthPickerRef} index={-1} scroll onClose={() => setMonthPickerOpen(false)}>
        {monthPickerOpen ? (
          <MonthPicker
            offset={monthOffset}
            onClose={() => monthPickerRef.current?.close()}
            onPick={(o) => {
              setMonthOffset(o);
              monthPickerRef.current?.close();
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
