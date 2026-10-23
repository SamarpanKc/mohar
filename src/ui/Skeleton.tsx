import { StyleSheet, View, type DimensionValue } from 'react-native';

import { useTheme } from './useTheme';

/** A grey bar for loading states. No shimmer (spec §5 Skeleton row). */
export function SkeletonBar({ width, height }: { width: DimensionValue; height: number }) {
  const t = useTheme();
  return (
    <View style={{ width, height, borderRadius: t.radius.full, backgroundColor: t.colors.surfaceSunken }} />
  );
}

/** Same box as a transaction row. */
export function SkeletonRow() {
  const t = useTheme();
  const sk = t.size.skeleton;
  return (
    <View
      style={[
        styles.row,
        {
          minHeight: t.size.rowMinHeight,
          paddingVertical: t.size.row.paddingV,
          paddingHorizontal: t.size.row.paddingH,
          gap: t.spacing.smd,
        },
      ]}>
      <View
        style={{
          width: t.size.avatar,
          height: t.size.avatar,
          borderRadius: t.radius.avatarSquare,
          backgroundColor: t.colors.surfaceSunken,
        }}
      />
      <View style={[styles.middle, { gap: t.spacing.xxs }]}>
        <SkeletonBar width="58%" height={sk.line1} />
        <SkeletonBar width="40%" height={sk.line2} />
      </View>
      <SkeletonBar width={sk.right} height={sk.line1} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1 },
});
