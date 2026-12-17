import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { Icon, Text, useTheme } from '@/ui';
import { radius, size, spacing } from '@/ui/theme';

/** One of Mohar's own notifications, as it looks on the phone. */
export function SampleAlert({ when, title, text }: { when: string; title: string; text: string }) {
  const t = useTheme();
  return (
    <View accessible style={[styles.card, { backgroundColor: t.colors.mist, borderRadius: t.radius.lg }]}>
      <View style={[styles.tile, { backgroundColor: t.colors.brand }]}>
        <Icon name="Activity" size={18} color="onBrand" strokeWidth={2.4} />
      </View>
      <View style={styles.fill}>
        <Text variant="metaSm" color="deep">{`${strings.onboarding.brand} · ${when}`}</Text>
        <Text variant="body" color="tileInk" numberOfLines={2}>{title}</Text>
        <Text variant="meta" color="deep">{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', padding: spacing.md, gap: spacing.sm },
  tile: { width: size.logoTile, height: size.logoTile, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1, gap: size.gap.hair },
});
