import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { Icon, Money, Text, hueToken, toIconName, useTheme } from '@/ui';

import type { CategoryTotal } from './selectors';

const BAR_HEIGHT = 8;
const MARKER = { width: 2, height: 14 };

/** "By category": a bar per category, with a marker at last month's total. */
export function CategoryList({
  categories,
  previousName,
  masked,
}: {
  categories: readonly CategoryTotal[];
  previousName: string;
  masked: boolean;
}) {
  const t = useTheme();
  const max = Math.max(1, ...categories.map((c) => Math.max(c.total, c.previous)));
  return (
    <View style={[{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, paddingTop: t.spacing.lg, overflow: 'hidden' }, t.shadow.shadowSm]}>
      <View style={[styles.row, { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xs }]}>
        <Text variant="titleSection" accessibilityRole="header" style={styles.flex}>
          {strings.monthScreen.byCategory}
        </Text>
        <View style={[styles.row, { gap: t.spacing.xs }]}>
          <View style={{ width: MARKER.width, height: MARKER.height, backgroundColor: t.colors.ink }} />
          <Text variant="metaSm" color="inkSubtle">
            {previousName}
          </Text>
        </View>
      </View>
      {categories.map((c, i) => {
        const fill = c.hue ? t.colors[hueToken[c.hue]] : t.colors.inkSubtle;
        return (
          <View
            key={c.key}
            style={{
              paddingHorizontal: t.spacing.lg,
              paddingVertical: t.spacing.smd,
              gap: t.spacing.sm,
              borderTopWidth: i === 0 ? 0 : t.size.hairline,
              borderTopColor: t.colors.line,
            }}>
            <View style={[styles.row, { gap: t.spacing.sm }]}>
              <View
                style={[
                  styles.tile,
                  { width: t.size.listTile, height: t.size.listTile, borderRadius: t.radius.md, backgroundColor: c.hue ? fill : t.colors.surfaceSunken },
                ]}>
                <Icon name={toIconName(c.icon) ?? 'CircleHelp'} size={18} color={c.hue ? 'tileInk' : 'inkMuted'} />
              </View>
              <View style={styles.flex}>
                <Text variant="body" numberOfLines={1}>
                  {c.name ?? strings.monthScreen.uncategorized}
                </Text>
                <Text variant="meta" color="inkMuted">
                  {strings.monthScreen.payments(c.count)}
                </Text>
              </View>
              <Money paisa={c.total} size="row" masked={masked} />
            </View>
            <View style={[styles.track, { height: BAR_HEIGHT, borderRadius: t.radius.full, backgroundColor: t.colors.surfaceSunken }]}>
              <View style={{ width: `${(c.total / max) * 100}%`, height: '100%', borderRadius: t.radius.full, backgroundColor: fill }} />
              {c.previous > 0 ? (
                <View
                  style={[
                    styles.marker,
                    {
                      left: `${(c.previous / max) * 100}%`,
                      width: MARKER.width,
                      height: MARKER.height,
                      top: (BAR_HEIGHT - MARKER.height) / 2,
                      backgroundColor: t.colors.ink,
                    },
                  ]}
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  track: { justifyContent: 'center' },
  marker: { position: 'absolute', marginLeft: -1 },
});
