import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { formatMoney, maskedMoney } from '@/lib/money';
import { Text, useTheme } from '@/ui';

export function DayHeader({
  label,
  spent,
  count = 2,
  masked,
}: {
  label: string;
  spent: number;
  count?: number;
  masked: boolean;
}) {
  const t = useTheme();
  const h = t.size.dayHeader;
  return (
    <View
      style={[
        styles.row,
        { paddingTop: h.paddingTop, paddingBottom: h.paddingBottom, paddingHorizontal: h.paddingH, gap: t.spacing.xs },
      ]}>
      <Text variant="chip" color="inkMuted" accessibilityRole="header" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      {spent > 0 && count >= 2 ? (
        <Text variant="metaStrong" color="inkSubtle">
          {strings.day.spent(masked ? maskedMoney() : formatMoney(spent))}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { flexShrink: 1 },
});
