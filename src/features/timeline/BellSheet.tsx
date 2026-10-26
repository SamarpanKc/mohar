import { router } from 'expo-router';
import { View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { clockLabel } from '@/features/reminder/reminderText';
import { t as strings } from '@/i18n/en';
import { useSettings } from '@/lib/settings';
import { ListGroup, ListRow, Text, useTheme } from '@/ui';

/**
 * The bell: tonight's line (the same words as the evening reminder) and what is
 * waiting, each one tap from fixing.
 */
export function BellSheet({ line, needsLook, duplicates, onClose }: {
  line: { title: string; text: string };
  needsLook: number;
  duplicates: number;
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
        <ListRow icon="Bell" title={b.reminder}
          value={settings.reminderOn ? clockLabel(settings.reminderTime) : b.off} onPress={() => go('/capture')} />
      </ListGroup>
    </View>
  );
}
