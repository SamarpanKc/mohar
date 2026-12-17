import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale, hitSlopFor } from './PressableScale';
import { Text } from './Text';
import type { ColorToken, TypeVariant } from './theme';
import { useTheme } from './useTheme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass' | 'light' | 'ghostLight';
export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  /** Put the icon after the label ("Continue →"). */
  iconEnd?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const labelVariant: Record<ButtonSize, TypeVariant> = { sm: 'chip', md: 'label', lg: 'labelLg' };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconEnd = false,
  disabled = false,
  fullWidth = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const t = useTheme();
  const height = t.size.button[size];
  const paddingHorizontal = t.size.buttonPadding[size];

  const look: Record<ButtonVariant, { bg: ColorToken | null; fg: ColorToken }> = {
    primary: { bg: 'brand', fg: 'onBrand' },
    secondary: { bg: 'surfaceSunken', fg: 'ink' },
    ghost: { bg: null, fg: 'brandText' },
    danger: { bg: 'dangerSoft', fg: 'danger' },
    glass: { bg: 'scrimLight', fg: 'mist' },
    /** The main action on a dark gradient (Welcome). */
    light: { bg: 'mist', fg: 'deep' },
    /** The quiet way out on a dark gradient. */
    ghostLight: { bg: null, fg: 'mist' },
  };
  const { bg, fg } = look[variant];

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={hitSlopFor(height, height)}
      style={[
        styles.base,
        {
          minHeight: height,
          paddingHorizontal,
          borderRadius: t.radius.full,
          gap: t.spacing.xs,
          backgroundColor: bg ? t.colors[bg] : 'transparent',
          opacity: disabled ? t.motion.disabledOpacity : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}>
      {icon && !iconEnd ? (
        <View>
          <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} />
        </View>
      ) : null}
      <Text variant={labelVariant[size]} color={fg} numberOfLines={1}>
        {label}
      </Text>
      {icon && iconEnd ? (
        <View>
          <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} />
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
