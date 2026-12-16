import { router } from 'expo-router';
import { View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { t as strings } from '@/i18n/en';
import { formatMoney } from '@/lib/money';
import { Button, ListGroup, ListRow, Money, Text, useTheme } from '@/ui';

import type { WeeklyStory } from './insights';

/** Sunday weekly story sheet: the 7-day week that just finished, in a few clear numbers. */
export function WeeklyStorySheet({ story, onClose }: { story: WeeklyStory; onClose: () => void }) {
  const t = useTheme();
  const s = strings.timeline;

  const openMonth = () => {
    onClose();
    router.push('/(tabs)/month');
  };

  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={s.weeklyTitle} onClose={onClose} />
      <View
        style={{
          backgroundColor: t.colors.surfaceSunken,
          borderRadius: t.radius.lg,
          padding: t.spacing.md,
          gap: t.spacing.xxs,
        }}>
        <Text variant="meta" color="inkMuted">
          {story.rangeLabel}
        </Text>
        <Money paisa={story.spent} size="card" />
        <Text variant="meta" color="inkMuted">
          {s.weeklyPayments(story.count)}
        </Text>
      </View>
      <ListGroup>
        {story.topCategory ? (
          <ListRow
            icon="Tag"
            title={s.weeklyTopCategory}
            value={`${story.topCategory.name} · ${formatMoney(story.topCategory.total)}`}
          />
        ) : null}
        <ListRow
          icon="Check"
          tone={story.noSpendDays > 0 ? 'done' : 'default'}
          title={s.weeklyNoSpend}
          value={s.weeklyNoSpendCount(story.noSpendDays)}
        />
        {story.busiestDay ? (
          <ListRow
            icon="ChartColumn"
            title={s.weeklyBusiest}
            value={`${story.busiestDay.label} · ${formatMoney(story.busiestDay.spent)}`}
          />
        ) : null}
      </ListGroup>
      <Button fullWidth size="lg" label={s.weeklySeeMonth} onPress={openMonth} />
    </View>
  );
}
