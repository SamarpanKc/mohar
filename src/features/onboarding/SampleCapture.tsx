import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { rise } from '@/features/onboarding/rise';
import { t as strings } from '@/i18n/en';
import { Icon, Money, Text, useTheme, type IconName } from '@/ui';
import { radius, size, spacing } from '@/ui/theme';

const s = strings.onboarding.sample;
/** The example payment, in minor units. An illustration, not the user's data. */
export const SAMPLE_MINOR = 45000;

/**
 * A bank message turns into a payment, showing only what Mohar really reads from
 * one: amount, bank, time and category. No payee name: many messages carry none.
 */
export function SampleCapture({ icon, animate }: { icon: IconName; animate: boolean }) {
  const t = useTheme();
  const enter = (delay: number) => (animate ? rise(delay) : undefined);
  return (
    <View accessible accessibilityLabel={s.a11y} style={{ gap: t.spacing.xs }}>
      <Animated.View entering={enter(0)}
        style={{ backgroundColor: t.colors.scrimLight, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xxs }}>
        <View style={[styles.row, { gap: t.spacing.xxs }]}>
          <Icon name={icon} size={14} color="mist" />
          <Text variant="captionCaps" color="mist">{s.sender}</Text>
        </View>
        <Text variant="meta" color="mist">{s.body}</Text>
      </Animated.View>
      <Animated.View entering={enter(180)} style={styles.center}>
        <Icon name="ArrowDown" size={20} color="spark" strokeWidth={2.4} />
      </Animated.View>
      <Animated.View entering={enter(300)} style={[styles.row, styles.payment, { backgroundColor: t.colors.mist, borderRadius: t.radius.lg }]}>
        <View style={[styles.tile, { backgroundColor: t.colors.spark }]}>
          <Icon name="Coffee" size={20} color="tileInk" />
        </View>
        <View style={styles.fill}>
          <Text variant="body" color="tileInk" numberOfLines={1}>{s.category}</Text>
          <Text variant="meta" color="deep" numberOfLines={1}>{s.meta}</Text>
        </View>
        <Money paisa={SAMPLE_MINOR} size="row" tone="tileInk" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  payment: { padding: spacing.md, gap: spacing.sm },
  center: { alignItems: 'center' },
  fill: { flex: 1, gap: size.gap.hair },
  tile: { width: size.avatar, height: size.avatar, borderRadius: radius.avatarSquare, alignItems: 'center', justifyContent: 'center' },
});
