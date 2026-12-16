import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { searchPayments, searchSummary, type SearchFilter } from '@/features/search/searchPayments';
import { DayCard } from '@/features/timeline/DayCard';
import { DayHeader } from '@/features/timeline/DayHeader';
import { useTimelineRows } from '@/features/timeline/queries';
import { buildFeed, type FeedItem } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { currentCurrency, formatMoney, maskedMoney } from '@/lib/money';
import { useNow } from '@/lib/useNow';
import { Chip, EmptyState, IconButton, Text, type, useTheme } from '@/ui';

const FILTERS: SearchFilter[] = ['all', 'out', 'in', 'review'];

/** Search every payment on the phone by payee, category, bank, note or amount. */
export default function SearchScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const s = strings.searchScreen;
  const { rows } = useTimelineRows();
  const now = useNow();
  const masked = useAmountsHidden();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  // Typing stays smooth on long histories: results follow a beat behind the keys.
  const deferred = useDeferredValue(query);
  const results = searchPayments(rows, deferred, filter, currentCurrency().exponent);
  const summary = results ? searchSummary(results) : null;
  const feed: FeedItem[] = results ? buildFeed(results, now) : [];

  const empty = results === null
    ? <EmptyState icon="Search" title={strings.a11y.search} text={s.hint} />
    : <EmptyState icon="Search" title={s.none(deferred.trim())} text={s.noneText} />;

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <View style={{ paddingTop: insets.top + t.size.topBarOffset, paddingHorizontal: t.spacing.md, gap: t.spacing.sm, paddingBottom: t.spacing.xs }}>
        <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
          <IconButton icon="ChevronLeft" accessibilityLabel={strings.a11y.back} onPress={() => router.back()} />
          <View style={[styles.row, styles.flex, { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.full, paddingLeft: t.spacing.md, minHeight: t.size.pill }]}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              autoFocus
              placeholder={s.placeholder}
              placeholderTextColor={t.colors.inkSubtle}
              returnKeyType="search"
              accessibilityLabel={strings.a11y.search}
              style={[type.body, styles.flex, { color: t.colors.ink, includeFontPadding: false }]}
            />
            {query ? <IconButton icon="X" variant="ghost" size="sm" accessibilityLabel={s.clear} onPress={() => setQuery('')} /> : null}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.xs }}>
          {FILTERS.map((f) => (
            <Chip key={f} label={s[f]} state={filter === f ? 'selected' : 'default'} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>
        {summary && summary.count > 0 ? (
          <Text variant="meta" color="inkMuted" accessibilityLiveRegion="polite">
            {s.summary(summary.count, masked ? maskedMoney() : formatMoney(summary.out), masked ? maskedMoney() : formatMoney(summary.in))}
          </Text>
        ) : null}
      </View>
      <FlashList<FeedItem>
        data={feed}
        extraData={masked}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={<View style={{ paddingTop: t.spacing.xl }}>{empty}</View>}
        renderItem={({ item }) =>
          item.type === 'header'
            ? <DayHeader label={item.label} spent={item.spent} count={item.count} masked={masked} />
            : <DayCard rows={item.rows} masked={masked} plain />
        }
        contentContainerStyle={{ paddingHorizontal: t.spacing.md, paddingBottom: insets.bottom + t.spacing.xl }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
