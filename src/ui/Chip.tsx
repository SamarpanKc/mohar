import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale, hitSlopFor } from './PressableScale';
import { Text } from './Text';
import type { ColorToken } from './theme';
import { useTheme } from './useTheme';

export type ChipState = 'default' | 'selected' | 'suggested';

export type ChipProps = {
  label: string;
  onPress?: () => void;
  state?: ChipState;
  icon?: IconName;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Chip({ label, onPress, state = 'default', icon, accessibilityLabel, style }: ChipProps) {
  const t = useTheme();
  const look: Record<ChipState, { bg: ColorToken; fg: ColorToken }> = {
    default: { bg: 'surfaceSunken', fg: 'ink' },
    selected: { bg: 'ink', fg: 'surfaceRaised' },
    suggested: { bg: 'brandSoft', fg: 'brandText' },
  };
  const { bg, fg } = look[state];
  const leading: IconName | undefined = icon ?? (state === 'suggested' ? 'Check' : undefined);

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: state === 'selected' }}
      onPress={onPress}
      hitSlop={hitSlopFor(0, t.size.chip)}
      style={[
        styles.base,
        {
          minHeight: t.size.chip,
          paddingHorizontal: t.spacing.smd,
          borderRadius: t.radius.full,
          gap: t.size.gap.chip,
          backgroundColor: t.colors[bg],
        },
        style,
      ]}>
      {leading ? <Icon name={leading} size={16} color={fg} /> : null}
      <Text variant="chip" color={fg} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
});
