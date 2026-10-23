import { useEffect } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { t as strings } from '@/i18n/en';
import { deviceLocale } from '@/lib/locale';
import { currentCurrency, formatMoney, groupDigits, moneyParts, toMinor } from '@/lib/money';
import { FRACTION_RATIO, SIGN_RATIO, gapFontSize, symbolRatio, useTheme } from '@/ui';

/**
 * The amount as it is being typed, styled like <Money size="xl">, so "350." and
 * "350.5" show exactly what was pressed. Empty is "Rs 0" in inkSubtle.
 */
export function AmountDisplay({ text, received }: { text: string; received: boolean }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const base = t.type.amountXl;
  const fontSize = base.fontSize ?? 56;
  const letterSpacing = base.letterSpacing ?? 0;
  const empty = text === '';
  const [whole, decimals] = text.split('.');
  const color = empty ? t.colors.inkSubtle : received ? t.colors.moneyIn : t.colors.ink;
  const part = (ratio: number) => ({ fontSize: fontSize * ratio, letterSpacing: letterSpacing * ratio });
  const minor = toMinor(text) ?? 0;
  const currency = currentCurrency();
  const p = moneyParts(0, received ? 'in' : 'out', currency);
  const { groupSeparator, decimalSeparator } = deviceLocale();

  // Caret blinks once a second; static with reduce-motion.
  const caret = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      caret.value = 1;
      return;
    }
    const half = t.motion.caretBlink / 2;
    caret.value = withRepeat(
      withSequence(withDelay(half, withTiming(0, { duration: 0 })), withDelay(half, withTiming(1, { duration: 0 }))),
      -1,
    );
  }, [reduceMotion, caret, t.motion.caretBlink]);
  const caretStyle = useAnimatedStyle(() => ({ opacity: caret.value }));

  const symbol = <RNText style={part(symbolRatio.xl)}>{p.symbol}</RNText>;
  const gap = p.spaced ? <RNText style={{ fontSize: gapFontSize(fontSize), letterSpacing: 0 }}> </RNText> : null;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={strings.quickAdd.amountLabel(formatMoney(minor, received ? 'in' : 'out'))}
      accessibilityLiveRegion="polite"
      style={[styles.row, { paddingTop: t.size.topBarOffset, paddingBottom: t.size.gap.hair }]}>
      <RNText numberOfLines={1} adjustsFontSizeToFit style={[base, styles.text, { color, fontVariant: ['tabular-nums'] }]}>
        {received ? <RNText style={part(SIGN_RATIO)}>{p.sign}</RNText> : null}
        {p.symbolAfter ? null : symbol}
        {p.symbolAfter ? null : gap}
        {empty ? '0' : groupDigits(whole === '' ? '0' : whole, currency.grouping, groupSeparator)}
        {decimals !== undefined ? <RNText style={part(FRACTION_RATIO)}>{`${decimalSeparator}${decimals}`}</RNText> : null}
        {p.symbolAfter ? gap : null}
        {p.symbolAfter ? symbol : null}
      </RNText>
      <Animated.View
        style={[{ width: t.size.caret.width, height: t.size.caret.height, backgroundColor: t.colors.brandText }, caretStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  text: { includeFontPadding: false, flexShrink: 1 },
});
