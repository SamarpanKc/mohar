import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import type { ColorToken } from './theme';
import { useTheme } from './useTheme';

/** Uppercase label above a group ("CAPTURE", "History"). */
export function SectionLabel({ children }: { children: string }) {
  const t = useTheme();
  return (
    <Text
      variant="eyebrow"
      color="inkSubtle"
      accessibilityRole="header"
      style={{ paddingHorizontal: t.spacing.xxs, paddingTop: t.spacing.xs }}>
      {children}
    </Text>
  );
}

/** A card of rows with dividers between them (day-card style). */
export function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View
      style={[
        { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl, paddingVertical: t.spacing.xxs, overflow: 'hidden' },
        t.shadow.shadowSm,
        style,
      ]}>
      {items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 ? (
            <View
              style={{
                height: t.size.hairline,
                marginLeft: t.size.row.paddingH + t.size.listTile + t.spacing.smd,
                marginRight: 0,
                backgroundColor: t.colors.line,
              }}
            />
          ) : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export type ListRowTone = 'default' | 'brand' | 'danger' | 'done';

export type ListRowProps = {
  icon?: IconName;
  /** Replaces the icon tile (an avatar, for example). */
  leading?: ReactNode;
  title: string;
  /** Second line under the title. */
  meta?: string | null;
  metaColor?: ColorToken;
  /** Right-aligned value ("Food & drinks"). */
  value?: string | null;
  /** Custom trailing element (switch, amount). Replaces value + chevron. */
  trailing?: ReactNode;
  onPress?: () => void;
  tone?: ListRowTone;
  chevron?: boolean;
  accessibilityLabel?: string;
};

/** The ListRow in the components card: icon tile, title, optional meta, value and chevron. */
export function ListRow({
  icon,
  leading,
  title,
  meta,
  metaColor = 'inkMuted',
  value,
  trailing,
  onPress,
  tone = 'default',
  chevron,
  accessibilityLabel,
}: ListRowProps) {
  const t = useTheme();
  const look: Record<ListRowTone, { tile: ColorToken; glyph: ColorToken; title: ColorToken }> = {
    default: { tile: 'surfaceSunken', glyph: 'inkMuted', title: 'ink' },
    brand: { tile: 'brandSoft', glyph: 'brandText', title: 'ink' },
    danger: { tile: 'dangerSoft', glyph: 'danger', title: 'danger' },
    done: { tile: 'moneyInSoft', glyph: 'moneyIn', title: 'ink' },
  };
  const l = look[tone];
  const showChevron = chevron ?? (onPress !== undefined && trailing === undefined && tone !== 'danger');

  const body = (
    <>
      {leading ?? (icon ? (
        <View
          style={[
            styles.tile,
            { width: t.size.listTile, height: t.size.listTile, borderRadius: t.radius.md, backgroundColor: t.colors[l.tile] },
          ]}>
          <Icon name={icon} size={20} color={l.glyph} />
        </View>
      ) : null)}
      <View style={[styles.middle, { gap: t.size.gap.hair }]}>
        <Text variant="body" color={l.title}>
          {title}
        </Text>
        {meta ? (
          <Text variant="meta" color={metaColor}>
            {meta}
          </Text>
        ) : null}
      </View>
      {trailing ?? (
        <>
          {value ? (
            <Text variant="meta" color="inkMuted" numberOfLines={1} style={styles.value}>
              {value}
            </Text>
          ) : null}
          {showChevron ? <Icon name="ChevronRight" size={20} color="inkSubtle" /> : null}
        </>
      )}
    </>
  );

  const rowStyle = {
    minHeight: t.size.fieldRow + t.spacing.xs,
    paddingVertical: t.size.row.paddingV,
    paddingHorizontal: t.size.row.paddingH,
    gap: t.spacing.smd,
  };

  if (!onPress) {
    return (
      <View style={[styles.row, rowStyle]} accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, value].filter(Boolean).join(', ')}
      onPress={onPress}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [styles.row, rowStyle, pressed ? { backgroundColor: t.colors.surfaceSunken } : null]}>
      {body}
    </Pressable>
  );
}

/** Small pill: "Captured from Nabil SMS". */
export function Tag({ icon, label, tone = 'brand' }: { icon?: IconName; label: string; tone?: 'brand' | 'attention' | 'done' }) {
  const t = useTheme();
  const look = {
    brand: { bg: 'brandSoft', fg: 'brandText' },
    attention: { bg: 'attentionSoft', fg: 'attention' },
    done: { bg: 'moneyInSoft', fg: 'moneyIn' },
  } as const;
  const l = look[tone];
  return (
    <View
      style={[
        styles.tag,
        {
          minHeight: t.size.tag.height,
          paddingHorizontal: t.size.tag.paddingH,
          borderRadius: t.radius.sm,
          gap: t.size.gap.dot,
          backgroundColor: t.colors[l.bg],
        },
      ]}>
      {icon ? <Icon name={icon} size={14} color={l.fg} /> : null}
      <Text variant="caption" color={l.fg}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1 },
  value: { flexShrink: 1, maxWidth: '50%' },
  tag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center' },
});
