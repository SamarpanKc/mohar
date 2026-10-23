import { useColorScheme } from 'react-native';

import { useSettings } from '@/lib/settings';

import {
  colors,
  gradients,
  motion,
  radius,
  shadows,
  size,
  spacing,
  type,
  type Gradient,
  type Palette,
  type Shadows,
} from './theme';

export type Scheme = 'light' | 'dark';

export type Theme = {
  scheme: Scheme;
  colors: Palette;
  spacing: typeof spacing;
  radius: typeof radius;
  shadow: Shadows;
  type: typeof type;
  gradient: Gradient;
  size: typeof size;
  motion: typeof motion;
};

const themes: Record<Scheme, Theme> = {
  light: { scheme: 'light', colors: colors.light, spacing, radius, shadow: shadows.light, type, gradient: gradients.light, size, motion },
  dark: { scheme: 'dark', colors: colors.dark, spacing, radius, shadow: shadows.dark, type, gradient: gradients.dark, size, motion },
};

/** The theme for Settings › Theme (default: follow the system). Objects are stable per scheme. */
export function useTheme(): Theme {
  const system = useColorScheme();
  const { theme } = useSettings();
  const scheme: Scheme = theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : theme;
  return themes[scheme];
}
