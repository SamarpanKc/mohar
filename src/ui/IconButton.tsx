import { StyleSheet, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale, hitSlopFor } from './PressableScale';
import { fonts, type ColorToken } from './theme';
import { useTheme } from './useTheme';

export type IconButtonVariant = 'surface' | 'brand' | 'glass' | 'ghost';
export type IconButtonSize = 'sm' | 'md' | 'lg';

export type IconButtonProps = {
  icon: IconName;
  /** Required: icon-only controls must say what they do. */
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  /** Icon colour override (defaults follow the variant). */
  color?: ColorToken;
  /** 8 dp danger dot, e.g. unread notifications. */
  badge?: boolean;
  /** Numeric count pill (hidden when 0 or omitted). Takes precedence over `badge`. */
  badgeCount?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

const iconSize: Record<IconButtonSize, number> = { sm: 20, md: 22, lg: 24 };

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  size = 'md',
  color,
  badge = false,
  badgeCount,
  disabled = false,
  style,
}: IconButtonProps) {
  const t = useTheme();
  const box = t.size.iconButton[size];

  const look: Record<IconButtonVariant, { bg: ColorToken | null; fg: ColorToken; extra?: ViewStyle }> = {
    surface: { bg: 'surfaceRaised', fg: 'ink', extra: t.shadow.shadowSm },
    brand: { bg: 'brand', fg: 'onBrand' },
    glass: { bg: 'scrimLight', fg: 'mist' },
    ghost: { bg: null, fg: 'ink' },
  };
  const { bg, fg, extra } = look[variant];
  const count = badgeCount && badgeCount > 0 ? (badgeCount > 99 ? '99+' : String(badgeCount)) : null;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      scaleTo={t.motion.pressScale.iconButton}
      hitSlop={hitSlopFor(box)}
      style={[
        styles.base,
        {
          width: box,
          height: box,
          borderRadius: t.radius.full,
          backgroundColor: bg ? t.colors[bg] : 'transparent',
          opacity: disabled ? t.motion.disabledOpacity : 1,
        },
        extra,
        style,
      ]}>
      <Icon name={icon} size={iconSize[size]} color={color ?? fg} />
      {count ? (
        <View
          style={[
            styles.countBadge,
            {
              minWidth: t.size.badgeCount.minWidth,
              height: t.size.badgeCount.height,
              paddingHorizontal: t.size.badgeCount.paddingH,
              borderRadius: t.radius.full,
              backgroundColor: t.colors.danger,
              top: box * 0.08,
              right: box * 0.06,
            },
          ]}>
          <RNText
            maxFontSizeMultiplier={1.1}
            style={{
              fontFamily: fonts.manropeBold,
              fontSize: t.type.micro.fontSize,
              lineHeight: t.type.micro.lineHeight,
              color: t.colors.onBrand,
              includeFontPadding: false,
            }}>
            {count}
          </RNText>
        </View>
      ) : badge ? (
        <View
          style={[
            styles.badge,
            {
              width: t.size.dot,
              height: t.size.dot,
              borderRadius: t.radius.full,
              backgroundColor: t.colors.danger,
              top: box * 0.22,
              right: box * 0.24,
            },
          ]}
        />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute' },
  countBadge: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
