import { tickHaptic } from '@/lib/haptics';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Divider } from '@/features/timeline/DayCard';
import { Icon, Text, useTheme, type IconName } from '@/ui';

/** A day-card-style group of rows. `flush` inside a sheet: rows line up with its title, as there is no card edge to see. */
export function PickerCard({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  const t = useTheme();
  // One child arrives as a single node, not an array; toArray also drops null and false.
  const items = Children.toArray(children);
  return (
    <View
      style={[
        {
          backgroundColor: t.colors.surfaceRaised,
          borderRadius: t.radius.xl,
          overflow: 'hidden',
          marginHorizontal: flush ? -t.size.row.paddingH : 0,
        },
      ]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <Divider /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export type PickerRowProps = {
  /** Avatar or icon tile; text-only choices (About you) leave it out. */
  leading?: ReactNode;
  title: string;
  meta?: string | null;
  selected?: boolean;
  onPress: () => void;
};

export function PickerRow({ leading, title, meta, selected = false, onPress }: PickerRowProps) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, meta].filter(Boolean).join(', ')}
      accessibilityState={{ selected }}
      onPress={() => { tickHaptic(); onPress(); }}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: t.size.rowMinHeight - t.spacing.xxs * 2,
          paddingVertical: t.size.row.paddingV,
          paddingHorizontal: t.size.row.paddingH,
          gap: t.spacing.smd,
        },
        pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
      ]}>
      {leading}
      <View style={[styles.middle, { gap: t.size.gap.tight }]}>
        <Text variant="body" numberOfLines={1}>
          {title}
        </Text>
        {meta ? (
          <Text variant="meta" color="inkMuted" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="Check" size={20} color="brandText" /> : null}
    </Pressable>
  );
}

/** Square brandSoft tile for "Add …" rows. */
export function ActionTile({ icon }: { icon: IconName }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.tile,
        {
          width: t.size.avatarPicker,
          height: t.size.avatarPicker,
          borderRadius: t.radius.avatarSquare,
          backgroundColor: t.colors.brandSoft,
        },
      ]}>
      <Icon name={icon} size={20} color="brandText" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1 },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
