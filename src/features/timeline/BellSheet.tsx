import { router } from 'expo-router';
import { View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { clockLabel } from '@/features/reminder/reminderText';
import { t as strings } from '@/i18n/en';
import { useSettings } from '@/lib/settings';
import { ListGroup, ListRow, SectionLabel, Text, useTheme, type IconName } from '@/ui';

/**
 * The bell: tonight's line (the same words as the evening reminder) and what is
 * waiting, each one tap from fixing.
 */
export function BellSheet({ line, needsLook, duplicates, autoSorted, insight, lastWeek, onLastWeek, streak, onClose }: {
  line: { title: string; text: string };
  needsLook: number;
  duplicates: number;
  /** Payments Mohar filed on its own. */
  autoSorted: number;
  /** This month's top category in a sentence; null when hidden or too early. */
  insight: string | null;
  /** What last week cost; opens the weekly story. */
  lastWeek: string | null;
  onLastWeek: () => void;
  streak: { label: string; icon: IconName; positive: boolean } | null;
  onClose: () => void;
}) {
  const t = useTheme();
  const b = strings.bell;
  const settings = useSettings();
  const go = (path: '/review' | '/capture') => { onClose(); router.push(path); };
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={b.title} onClose={onClose} />
      <View style={{ backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xxs }}>
        <Text variant="labelStrong">{line.title}</Text>
        <Text variant="bodyRead" color="inkMuted">{line.text}</Text>
      </View>
      <ListGroup>
        <ListRow icon="Tag" title={b.needsLook} value={String(needsLook)} onPress={() => go('/review')} />
        {duplicates > 0 ? (
          <ListRow icon="TriangleAlert" title={b.duplicates} value={String(duplicates)} onPress={() => go('/review')} />
        ) : null}
        {autoSorted > 0 ? (
          <ListRow
            icon="Sparkles"
            title={strings.review.autoSortedLine(autoSorted)}
            value={strings.review.checkAuto}
            onPress={() => {
              onClose();
              router.push({ pathname: '/review', params: { tab: 'auto' } });
            }}
          />
        ) : null}
        <ListRow icon="Bell" title={b.reminder}
          value={settings.reminderOn ? clockLabel(settings.reminderTime) : b.off} onPress={() => go('/capture')} />
      </ListGroup>
      {insight || lastWeek || streak ? (
        <View style={{ gap: t.spacing.xs }}>
          <SectionLabel>{b.spending}</SectionLabel>
          <ListGroup>
            {insight ? (
              <ListRow
                icon="ChartColumn"
                title={insight}
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/month');
                }}
              />
            ) : null}
            {lastWeek ? (
              <ListRow
                icon="Calendar"
                title={b.lastWeek}
                value={lastWeek}
                onPress={() => {
                  onClose();
                  onLastWeek();
                }}
              />
            ) : null}
            {streak ? <ListRow icon={streak.icon} title={streak.label} tone={streak.positive ? 'done' : 'default'} /> : null}
          </ListGroup>
        </View>
      ) : null}
    </View>
  );
}
