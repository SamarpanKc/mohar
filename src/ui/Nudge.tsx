import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import type { ColorToken } from './theme';
import { useTheme } from './useTheme';

export type NudgeTone = 'attention' | 'danger' | 'brand';

export type NudgeProps = {
  tone: NudgeTone;
  icon: IconName;
  title: string;
  text?: string;
  /** Short trailing action label next to the arrow, e.g. "Review". */
  actionLabel?: string;
  /** Makes the whole nudge one pressable with a trailing chevron. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function Nudge({ tone, icon, title, text, actionLabel, onPress, style }: NudgeProps) {
  const t = useTheme();
  const look: Record<NudgeTone, { bg: ColorToken; tile: ColorToken; glyph: ColorToken; action: ColorToken; raised: boolean }> = {
    attention: { bg: 'attentionSoft', tile: 'attention', glyph: 'surfaceRaised', action: 'attention', raised: false },
    danger: { bg: 'dangerSoft', tile: 'danger', glyph: 'surfaceRaised', action: 'danger', raised: false },
    brand: { bg: 'surfaceRaised', tile: 'brand', glyph: 'onBrand', action: 'brandText', raised: false },
  };
  const { bg, tile, glyph, action, raised } = look[tone];

  const body = (
    <>
      <View
        style={[
          styles.tile,
          {
            width: t.size.nudgeTile,
            height: t.size.nudgeTile,
            borderRadius: t.radius.md,
            backgroundColor: t.colors[tile],
          },
        ]}>
        <Icon name={icon} size={22} color={glyph} />
      </View>
      <View style={[styles.texts, { gap: t.size.gap.hair }]}>
        <Text variant="labelStrong">{title}</Text>
        {text ? (
          <Text variant="meta" color="inkMuted">
            {text}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        actionLabel ? (
          <View style={[styles.action, { gap: t.spacing.xxs }]}>
            <Text variant="chip" color={action}>
              {actionLabel}
            </Text>
            <Icon name="ArrowRight" size={16} color={action} />
          </View>
        ) : (
          <Icon name="ChevronRight" size={20} color="inkMuted" />
        )
      ) : null}
    </>
  );

  const box: StyleProp<ViewStyle> = [
    styles.row,
    {
      borderRadius: t.radius.lg,
      paddingVertical: t.spacing.smd,
      paddingLeft: t.spacing.smd,
      paddingRight: t.spacing.md,
      gap: t.spacing.smd,
      backgroundColor: t.colors[bg],
    },
    raised ? t.shadow.shadowSm : null,
    style,
  ];

  if (onPress) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={actionLabel ? `${title}, ${actionLabel}` : title}
        onPress={onPress}
        style={box}>
        {body}
      </PressableScale>
    );
  }
  return (
    <View accessibilityRole={tone === 'danger' ? 'alert' : undefined} style={box}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1 },
  action: { flexDirection: 'row', alignItems: 'center' },
});
