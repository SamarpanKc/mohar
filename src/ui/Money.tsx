import { Text as RNText } from 'react-native';

import { t as strings } from '@/i18n/en';
import { MASKED_DIGITS, moneyA11yLabel, moneyParts, type MoneyDirection } from '@/lib/money';
import { useSettings } from '@/lib/settings';

import type { ColorToken, TypeVariant } from './theme';
import { useTheme } from './useTheme';

export type MoneySize = 'sm' | 'row' | 'card' | 'hero' | 'xl';

const variantFor: Record<MoneySize, TypeVariant> = {
  sm: 'amountSm',
  row: 'amountRow',
  card: 'amountCard',
  hero: 'amountHero',
  xl: 'amountXl',
};

// Spec §5 Money: the symbol is 58% of the size, 50% on hero, 42% on xl.
export const symbolRatio: Record<MoneySize, number> = { sm: 0.58, row: 0.58, card: 0.58, hero: 0.5, xl: 0.42 };
export const SIGN_RATIO = 0.85;
export const FRACTION_RATIO = 0.58;
const GAP_EM = 0.12;
// A space in Inter Tight is about 0.25 em, so this size yields a 0.12 em gap.
const SPACE_EM = 0.25;
export const gapFontSize = (fontSize: number) => (fontSize * GAP_EM) / SPACE_EM;

export type MoneyProps = {
  /** Integer minor units (paisa, cents). */
  paisa: number;
  direction?: MoneyDirection;
  size?: MoneySize;
  /** Colour override, e.g. mist on the gradient, inkSubtle for an empty amount. */
  tone?: ColorToken;
  /** Shows "Rs ••,•••" (hide amounts). */
  masked?: boolean;
};

/**
 * An amount from integer minor units in the current currency: sign, a smaller
 * symbol, the major units, smaller decimals, all on one baseline, tabular.
 */
export function Money({ paisa, direction = 'out', size = 'row', tone, masked = false }: MoneyProps) {
  const t = useTheme();
  useSettings(); // re-render when the currency changes
  const base = t.type[variantFor[size]];
  const fontSize = base.fontSize ?? 16;
  const letterSpacing = base.letterSpacing ?? 0;
  const colorToken: ColorToken = tone ?? (direction === 'in' ? 'moneyIn' : 'ink');
  const p = moneyParts(paisa, direction);

  const part = (ratio: number) => ({ fontSize: fontSize * ratio, letterSpacing: letterSpacing * ratio });
  const symbol = <RNText style={part(symbolRatio[size])}>{p.symbol}</RNText>;
  const gap = p.spaced ? <RNText style={{ fontSize: gapFontSize(fontSize), letterSpacing: 0 }}> </RNText> : null;

  return (
    <RNText
      accessibilityLabel={masked ? strings.a11y.amountHidden : moneyA11yLabel(paisa, direction)}
      numberOfLines={1}
      style={[base, { color: t.colors[colorToken], fontVariant: ['tabular-nums'], includeFontPadding: false }]}>
      {p.sign && !masked ? <RNText style={part(SIGN_RATIO)}>{p.sign}</RNText> : null}
      {p.symbolAfter ? null : symbol}
      {p.symbolAfter ? null : gap}
      {masked ? MASKED_DIGITS : p.integer}
      {p.fraction && !masked ? <RNText style={part(FRACTION_RATIO)}>{p.fraction}</RNText> : null}
      {p.symbolAfter ? gap : null}
      {p.symbolAfter ? symbol : null}
    </RNText>
  );
}
