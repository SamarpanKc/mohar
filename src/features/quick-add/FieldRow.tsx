import { Pressable, StyleSheet } from 'react-native';

import { Icon, Text, useTheme } from '@/ui';

export type FieldRowProps = {
  label: string;
  value: string | null;
  placeholder?: string;
  onPress: () => void;
  first?: boolean;
};

/** Spec §5 Field rows: "To", "With". A line above the first row and under every row. */
export function FieldRow({ label, value, placeholder, onPress, first = false }: FieldRowProps) {
  const t = useTheme();
  const shown = value ?? placeholder ?? '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${shown}`}
      onPress={onPress}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: t.size.fieldRow,
          gap: t.spacing.xs + t.size.gap.hair,
          borderBottomWidth: t.size.hairline,
          borderTopWidth: first ? t.size.hairline : 0,
          borderColor: t.colors.line,
        },
        pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
      ]}>
      <Text variant="bodyRead" color="inkMuted" style={{ width: t.size.fieldLabel }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="body" color={value ? 'ink' : 'inkSubtle'} numberOfLines={1} style={styles.value}>
        {shown}
      </Text>
      <Icon name="ChevronRight" size={20} color="inkSubtle" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  value: { flex: 1 },
});
