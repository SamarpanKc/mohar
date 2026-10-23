import { StyleSheet, View } from 'react-native';

import type { Category } from '@/db/schema';
import { t as strings } from '@/i18n/en';
import { Chip, toIconName, useTheme } from '@/ui';

import { SheetTitle } from './AccountPicker';

export type CategoryPickerProps = {
  categories: readonly Category[];
  selectedId: string | null;
  onPick: (category: Category) => void;
  onClose: () => void;
};

/** The full category list behind "More". Chips wrap here. */
export function CategoryPicker({ categories, selectedId, onPick, onClose }: CategoryPickerProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={strings.categoryPicker.title} onClose={onClose} />
      <View style={[styles.wrap, { gap: t.spacing.xs }]}>
        {categories.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            icon={toIconName(c.icon)}
            state={c.id === selectedId ? 'selected' : 'default'}
            onPress={() => onPick(c)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
