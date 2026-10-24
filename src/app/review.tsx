import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBar } from '@/features/timeline/TopBar';
import { TimelineSkeleton } from '@/features/timeline/TimelineSkeleton';
import { TransactionRow } from '@/features/timeline/TransactionRow';
import { useTimelineRows } from '@/features/timeline/queries';
import { possibleDuplicates } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { useSettings } from '@/lib/settings';
import { EmptyState, Text, useTheme } from '@/ui';

export default function ReviewScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const { rows, loading, error } = useTimelineRows();
  const settings = useSettings();
  // Likely double counts first, then everything still waiting for a look.
  const duplicates = possibleDuplicates(rows);
  const data = [...rows.filter(row => duplicates.ids.has(row.id)), ...rows.filter(row => row.needsReview && !duplicates.ids.has(row.id))];
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.surface }}>
      <TopBar variant="detail" title={strings.review.title} />
      <FlatList data={data} keyExtractor={row => row.id}
        contentContainerStyle={{ padding: t.spacing.md, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.xs }}
        ListHeaderComponent={<Text variant="bodyRead" color="inkMuted" style={{ marginBottom: t.spacing.md }}>
          {duplicates.count > 0 ? `${strings.summary.duplicatesText} ${strings.captureImport.review}` : strings.captureImport.review}
        </Text>}
        ListEmptyComponent={loading ? <TimelineSkeleton /> : error ? <Text variant="bodyRead" color="danger">{strings.captureImport.failed}</Text> :
          <EmptyState icon="Check" title={strings.review.empty} text={strings.review.emptyText} />}
        renderItem={({ item }) => <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg }}>
          <TransactionRow row={item} masked={settings.hideAmountsOnOpen}
            onPress={() => router.push({ pathname: '/payment/[id]', params: { id: item.id } })} />
        </View>} />
    </View>
  );
}
