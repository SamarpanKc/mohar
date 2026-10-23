import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Text, useTheme, type IconName } from '@/ui';

import { TopBar } from './TopBar';
import { monthRange } from '@/lib/calendar';

export type PlaceholderTabProps = { title: string; icon: IconName; emptyTitle: string; emptyText: string };

/** Phase 1 People, Month and Accounts: title and an empty state (spec §6). */
export function PlaceholderTab({ title, icon, emptyTitle, emptyText }: PlaceholderTabProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const month = monthRange();
  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="tab" monthLabel={month.label} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.spacing.md,
          paddingTop: t.spacing.smd,
          paddingBottom: t.size.feedBottomPadding + insets.bottom,
          gap: t.spacing.smd,
        }}>
        <Text variant="titleScreen" accessibilityRole="header">
          {title}
        </Text>
        <EmptyState icon={icon} title={emptyTitle} text={emptyText} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
