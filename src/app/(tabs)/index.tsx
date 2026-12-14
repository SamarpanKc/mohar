import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { statsFromRows } from '@/features/reminder/dayStats';
import { tonightLine } from '@/features/reminder/reminder';
import { BellSheet } from '@/features/timeline/BellSheet';
import { CaptureOffBanner } from '@/features/timeline/CaptureOffBanner';
import { DayCard } from '@/features/timeline/DayCard';
import { DayHeader } from '@/features/timeline/DayHeader';
import { MonthSummary } from '@/features/timeline/MonthSummary';
import { useTimelineRows } from '@/features/timeline/queries';
import { buildFeed, monthSummary, possibleDuplicates, type FeedItem } from '@/features/timeline/selectors';
import { TimelineEmpty } from '@/features/timeline/TimelineEmpty';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar } from '@/features/timeline/TopBar';
import { skipsSms } from '@/features/about/answers';
import { useAccounts } from '@/features/accounts/useAccounts';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { updateSettings, useSettings } from '@/lib/settings';
import { reminderShownAt } from '@/lib/smsReader';
import { Nudge, Sheet, useTheme, type SheetRef } from '@/ui';

/** Screen 06 Timeline (states in Screen 07). Reads only from local SQLite. */
export default function TimelineScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { rows, loading } = useTimelineRows();
  const settings = useSettings();
  const [hideAmounts, setHideAmounts] = useState(settings.hideAmountsOnOpen);

  const now = new Date();
  const month = monthRange(now);
  const summary = monthSummary(rows, month);
  const { accounts, loading: accountsLoading } = useAccounts(month);
  const available = accounts.reduce((sum, a) => sum + a.balance, 0);
  const duplicates = possibleDuplicates(rows);
  const feed = loading ? [] : buildFeed(rows, now);
  const reviewCount = rows.reduce((n, r) => (r.needsReview ? n + 1 : n), 0);
  const masked = hideAmounts || loading || accountsLoading;
  // The bell: tonight's line and what is waiting. A reminder shown since you last opened it lights the dot.
  const bellRef = useRef<SheetRef>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [shownAt, setShownAt] = useState(0);
  const params = useLocalSearchParams<{ bell?: string }>();
  const openBell = () => {
    setBellOpen(true);
    void updateSettings({ bellSeenAt: Date.now() });
    requestAnimationFrame(() => bellRef.current?.snapToIndex(0));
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
  const tonight = tonightLine(statsFromRows(rows, reviewCount, now), now);
  const unread = reviewCount > 0 || duplicates.count > 0 || shownAt > settings.bellSeenAt;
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
        available={available}
        masked={masked}
        onToggleMasked={() => setHideAmounts((v) => !v)}
      />
      {/* One nudge per screen (spec §5): a likely double count first, then SMS being off, then your goal. Payments to review live behind the bell. */}
      {duplicates.count > 0 ? (
        <Nudge
          tone="attention"
          icon="TriangleAlert"
          title={strings.summary.duplicates(duplicates.count, formatMoney(duplicates.extra))}
          text={strings.summary.duplicatesText}
          onPress={() => router.push('/review')}
        />
      ) : (
        <CaptureOffBanner wantsSms={!skipsSms(settings.moneyKinds) || settings.moneyKinds.length === 0} payments={rows.length} fallback={goalNudge} />
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <TopBar
        variant="tab"
        monthLabel={month.label}
        onSearchPress={() => router.push('/search')}
        onBellPress={openBell}
        unread={unread}
      />
      <FlashList<FeedItem>
        data={feed}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        extraData={masked}
        ListHeaderComponent={header}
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
            <DayHeader label={item.label} spent={item.spent} masked={masked} />
          ) : (
            <DayCard rows={item.rows} masked={masked} />
          )
        }
        contentContainerStyle={{
          paddingHorizontal: t.spacing.md,
          paddingBottom: t.size.feedBottomPadding + insets.bottom,
        }}
        showsVerticalScrollIndicator={false}
      />
      <Sheet ref={bellRef} index={-1} onClose={() => setBellOpen(false)}>
        {bellOpen ? (
          <BellSheet line={tonight} needsLook={reviewCount} duplicates={duplicates.count} onClose={() => bellRef.current?.close()} />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
