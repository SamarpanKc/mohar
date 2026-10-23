import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CaptureOffBanner } from '@/features/timeline/CaptureOffBanner';
import { DayCard } from '@/features/timeline/DayCard';
import { DayHeader } from '@/features/timeline/DayHeader';
import { MonthSummary } from '@/features/timeline/MonthSummary';
import { useTimelineRows } from '@/features/timeline/queries';
import { ReviewBanner } from '@/features/timeline/ReviewBanner';
import { buildFeed, monthSummary, type FeedItem } from '@/features/timeline/selectors';
import { TimelineEmpty } from '@/features/timeline/TimelineEmpty';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TopBar } from '@/features/timeline/TopBar';
import { monthRange } from '@/lib/calendar';
import { useSettings } from '@/lib/settings';
import { useTheme } from '@/ui';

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
  const feed = loading ? [] : buildFeed(rows, now);
  const reviewCount = rows.reduce((n, r) => (r.needsReview ? n + 1 : n), 0);
  const masked = hideAmounts || loading;

  const header = (
    <View style={{ gap: t.spacing.smd, paddingTop: t.spacing.smd }}>
      <MonthSummary
        {...summary}
        monthName={month.name}
        masked={masked}
        onToggleMasked={() => setHideAmounts((v) => !v)}
      />
      {/* One nudge per screen (spec §5): payments to review come first, then SMS being off. */}
      {reviewCount > 0 ? <ReviewBanner count={reviewCount} /> : <CaptureOffBanner />}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="tab" monthLabel={month.label} />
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
