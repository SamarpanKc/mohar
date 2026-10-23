import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { tabularVariants, type ColorToken, type TypeVariant } from './theme';
import { useTheme } from './useTheme';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
  /** Force tabular figures on a non-amount style. */
  tabular?: boolean;
};

/**
 * All text in the app goes through here: one fontFamily per weight, no
 * fontWeight, no Android font padding, system font scale respected.
 */
export function Text({
  variant = 'body',
  color = 'ink',
  align,
  tabular,
  style,
  ...rest
}: TextProps) {
  const t = useTheme();
  const isTabular = tabular ?? tabularVariants.has(variant);
  return (
    <RNText
      {...rest}
      style={[
        t.type[variant],
        {
          color: t.colors[color],
          includeFontPadding: false,
          textAlign: align,
        },
        isTabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}
