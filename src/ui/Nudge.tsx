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
  /** Makes the whole nudge one pressable with a trailing chevron. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function Nudge({ tone, icon, title, text, onPress, style }: NudgeProps) {
  const t = useTheme();
  const look: Record<NudgeTone, { bg: ColorToken; tile: ColorToken; glyph: ColorToken; raised: boolean }> = {
    attention: { bg: 'attentionSoft', tile: 'attention', glyph: 'surfaceRaised', raised: false },
    danger: { bg: 'dangerSoft', tile: 'danger', glyph: 'surfaceRaised', raised: false },
    brand: { bg: 'surfaceRaised', tile: 'brand', glyph: 'onBrand', raised: false },
  };
  const { bg, tile, glyph, raised } = look[tone];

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
      {onPress ? <Icon name="ChevronRight" size={20} color="inkMuted" /> : null}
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
      <PressableScale accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={box}>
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
});
