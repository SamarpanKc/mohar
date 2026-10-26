import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CaptureOffBanner } from '@/features/timeline/CaptureOffBanner';
import { DayCard } from '@/features/timeline/DayCard';
import { DayHeader } from '@/features/timeline/DayHeader';
import { MonthSummary } from '@/features/timeline/MonthSummary';
import { useTimelineRows } from '@/features/timeline/queries';
import { ReviewBanner } from '@/features/timeline/ReviewBanner';
import { buildFeed, monthSummary, possibleDuplicates, type FeedItem } from '@/features/timeline/selectors';
import { TimelineEmpty } from '@/features/timeline/TimelineEmpty';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar } from '@/features/timeline/TopBar';
import { skipsSms } from '@/features/about/answers';
import { useAccounts } from '@/features/accounts/useAccounts';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { useSettings } from '@/lib/settings';
import { Nudge, useTheme } from '@/ui';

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
        monthName={month.name}
        available={available}
        masked={masked}
        onToggleMasked={() => setHideAmounts((v) => !v)}
      />
      {/* One nudge per screen (spec §5): a likely double count first, then payments to review, then SMS being off. */}
      {duplicates.count > 0 ? (
        <Nudge
          tone="attention"
          icon="TriangleAlert"
          title={strings.summary.duplicates(duplicates.count, formatMoney(duplicates.extra))}
          text={strings.summary.duplicatesText}
          onPress={() => router.push('/review')}
        />
      ) : reviewCount > 0 ? <ReviewBanner count={reviewCount} /> : (
        <CaptureOffBanner wantsSms={!skipsSms(settings.moneyKinds) || settings.moneyKinds.length === 0} fallback={goalNudge} />
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <TopBar
        variant="tab"
        monthLabel={month.label}
        onSearchPress={() => router.push('/search')}
        onBellPress={() => router.push('/review')}
        unread={reviewCount > 0 || duplicates.count > 0}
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
