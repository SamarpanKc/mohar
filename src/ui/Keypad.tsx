import * as Haptics from 'expo-haptics';
import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { deviceLocale } from '@/lib/locale';
import { currentCurrency } from '@/lib/money';

import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useTheme } from './useTheme';

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'del';

const ROWS: readonly (readonly KeypadKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'del'],
];

const MAX_FONT_SCALE = 1.3;

export type KeypadProps = {
  onKey: (key: KeypadKey) => void;
  /** Long press on delete clears the amount. */
  onClear?: () => void;
};

export function Keypad({ onKey, onClear }: KeypadProps) {
  const t = useTheme();

  const press = (key: KeypadKey) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onKey(key);
  };

  // No decimal key for currencies without minor units (JPY, KRW…).
  const decimals = currentCurrency().exponent > 0;
  const decimalLabel = deviceLocale().decimalSeparator;

  const labelFor = (key: KeypadKey) =>
    key === 'del' ? strings.a11y.deleteDigit : key === '.' ? strings.a11y.point : key;

  return (
    <View style={{ gap: t.spacing.xs }}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={[styles.row, { gap: t.spacing.xs }]}>
          {row.map((key) =>
            key === '.' && !decimals ? (
              <View key={key} style={styles.key} />
            ) : (
            <PressableScale
              key={key}
              accessibilityRole="button"
              accessibilityLabel={labelFor(key)}
              accessibilityHint={key === 'del' && onClear ? strings.a11y.clearAmount : undefined}
              onPress={() => press(key)}
              onLongPress={
                key === 'del' && onClear
                  ? () => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      onClear();
                    }
                  : undefined
              }
              scaleTo={t.motion.pressScale.key}
              style={[
                styles.key,
                {
                  height: t.size.key,
                  borderRadius: t.radius.field,
                  backgroundColor: t.colors.surfaceSunken,
                },
              ]}
              pressedStyle={{ backgroundColor: t.colors.line }}>
              {key === 'del' ? (
                <Icon name="Delete" size={24} color="ink" />
              ) : (
                <Text variant="keypadDigit" maxFontSizeMultiplier={MAX_FONT_SCALE}>
                  {key === '.' ? decimalLabel : key}
                </Text>
              )}
            </PressableScale>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  key: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
