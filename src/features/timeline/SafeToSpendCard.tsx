import { StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { formatMoney } from '@/lib/money';
import { Button, Icon, Money, PressableScale, Text, useTheme } from '@/ui';

import type { SafeToSpend } from './safeToSpend';

/** One plain line for where today stands. Never scolds: it says what still works. */
export function safeTexts(safe: SafeToSpend): { title: string; text: string } {
  const s = strings.safe;
  if (safe.status === 'reached') {
    return { title: s.reached, text: safe.over > 0 ? s.over(formatMoney(safe.over), safe.daysLeft) : s.newMonth(safe.daysLeft) };
  }
  if (safe.status === 'used') return { title: s.used, text: safe.tomorrow > 0 ? s.tomorrow(formatMoney(safe.tomorrow)) : s.within };
  if (safe.cappedByBalance) return { title: s.title, text: s.capped };
  if (safe.toSpare > 0) return { title: s.title, text: s.ahead(formatMoney(safe.toSpare)) };
  return { title: s.title, text: s.left(formatMoney(safe.limit - safe.spentBeforeToday - safe.spentToday), safe.daysLeft) };
}

/** Under the month card: what is safe to spend today. Tapping shows how it is worked out. */
export function SafeToSpendCard({ safe, masked, onPress }: { safe: SafeToSpend; masked: boolean; onPress: () => void }) {
  const t = useTheme();
  const s = strings.safe;
  const { title, text } = safeTexts(safe);
  const shownTitle = masked ? s.title : title;
  const shownText = masked ? s.daysLeft(safe.daysLeft) : text;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[shownTitle, masked ? strings.a11y.amountHidden : safe.status === 'ok' ? formatMoney(safe.amount) : null, shownText].filter(Boolean).join(', ')}
      accessibilityHint={s.hint}
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: t.colors.surfaceRaised,
          borderRadius: t.radius.lg,
          borderWidth: t.size.hairline,
          borderColor: t.colors.line,
          paddingVertical: t.spacing.sm,
          paddingHorizontal: t.spacing.md,
          gap: t.spacing.sm,
        },
      ]}>
      <View style={[styles.flex, { gap: t.size.gap.hair }]}>
        <Text variant="body">{shownTitle}</Text>
        <Text variant="meta" color="inkMuted">{shownText}</Text>
      </View>
      {masked || safe.status === 'ok' ? <Money paisa={safe.amount} size="card" masked={masked} /> : null}
      <Icon name="ChevronRight" size={18} color="inkSubtle" />
    </PressableScale>
  );
}

/** Shown once until a limit is set or "Not now": what the feature gives you, before what it asks. */
export function SafeToSpendSetup({ onSet, onLater }: { onSet: () => void; onLater: () => void }) {
  const t = useTheme();
  const s = strings.safe;
  return (
    <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.sm }}>
      <View style={{ gap: t.size.gap.hair }}>
        <Text variant="labelStrong">{s.setupTitle}</Text>
        <Text variant="bodyRead" color="inkMuted">{s.setupText}</Text>
      </View>
      <View style={[styles.wrap, { gap: t.spacing.sm }]}>
        <Button label={s.setLimit} onPress={onSet} />
        <Button variant="ghost" label={s.later} onPress={onLater} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  flex: { flex: 1 },
});
