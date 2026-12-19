import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, applyKey } from '@/features/quick-add/amount';
import { t as strings } from '@/i18n/en';
import { currentCurrency, formatMoney, type MoneyDirection } from '@/lib/money';
import { Button, Chip, Keypad, Money, Text, useTheme } from '@/ui';

import { WEEK_GOAL } from './budgetWeek';
import { safeTexts } from './SafeToSpendCard';
import type { LimitSuggestion, SafeToSpend } from './safeToSpend';

/** Explains today's number as a short sum, and sets the monthly limit behind it. */
export function SafeToSpendSheet({ safe, preview, suggestions, previousMonthName, masked, onSave, onClose }: {
  /** Null until a limit is set. */
  safe: SafeToSpend | null;
  /** What today would look like with another limit. */
  preview: (limit: number) => SafeToSpend;
  suggestions: readonly LimitSuggestion[];
  previousMonthName: string;
  masked: boolean;
  /** 0 turns it off. */
  onSave: (limit: number) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = strings.safe;
  const [editing, setEditing] = useState(safe === null);
  const [text, setText] = useState('');

  if (safe && !editing) {
    const { title, text: line } = safeTexts(safe);
    const left = safe.limit - safe.spentBeforeToday;
    return (
      <View style={{ gap: t.spacing.md }}>
        <SheetTitle title={masked ? s.title : title} onClose={onClose} />
        <View style={{ gap: t.spacing.xxs }}>
          <Money paisa={safe.amount} size="hero" masked={masked} />
          <Text variant="bodyRead" color="inkMuted">{masked ? s.daysLeft(safe.daysLeft) : line}</Text>
        </View>
        <View style={{ backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.sm }}>
          <SumRow label={s.limit} paisa={safe.limit} masked={masked} />
          <SumRow label={s.spentBefore} paisa={safe.spentBeforeToday} direction="reduce" masked={masked} />
          <View style={{ height: t.size.hairline, backgroundColor: t.colors.line }} />
          <SumRow label={s.shared(safe.daysLeft)} paisa={Math.abs(left)} direction={left < 0 ? 'reduce' : 'out'} masked={masked} />
          <SumRow label={s.todayShare} paisa={safe.perDay} masked={masked} />
          <SumRow label={s.spentToday} paisa={safe.spentToday} direction="reduce" masked={masked} />
        </View>
        {safe.toSpare > 0 ? <Text variant="meta" color="inkMuted">{s.normalDay}</Text> : null}
        <Text variant="meta" color="inkMuted">{s.note}</Text>
        <Text variant="meta" color="inkMuted">{s.goodDayNote(WEEK_GOAL)}</Text>
        <Button size="lg" fullWidth label={s.change} onPress={() => setEditing(true)} />
      </View>
    );
  }

  const limit = amountPaisa(text);
  const next = limit > 0 ? preview(limit) : null;
  const major = 10 ** currentCurrency().exponent;
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={s.editTitle} onClose={onClose} />
      <AmountDisplay text={text} received={false} />
      {/* What the limit means per day, as you type: the one thing people need to judge it. */}
      <Text variant="meta" color="inkMuted" align="center">
        {next && !masked
          ? next.perDay > 0 ? s.preview(formatMoney(next.perDay), next.daysLeft) : s.previewNone(formatMoney(next.spentBeforeToday))
          : safe && !masked ? s.now(formatMoney(safe.limit)) : s.editHelp}
      </Text>
      {suggestions.length > 0 && !masked ? (
        <View style={[styles.chips, { gap: t.spacing.xs }]}>
          {suggestions.map((option) => (
            <Chip
              key={option.kind}
              state={option.amount === limit ? 'selected' : 'default'}
              label={s.suggestion[option.kind](formatMoney(option.amount), previousMonthName)}
              onPress={() => setText(String(option.amount / major))}
            />
          ))}
        </View>
      ) : null}
      <Keypad onKey={(key) => setText((current) => applyKey(current, key))} onClear={() => setText('')} />
      <Button size="lg" fullWidth disabled={limit <= 0} label={limit > 0 ? s.save(formatMoney(limit)) : s.setLimit} onPress={() => onSave(limit)} />
      {safe ? <Button variant="ghost" fullWidth label={s.turnOff} onPress={() => onSave(0)} /> : null}
    </View>
  );
}

function SumRow({ label, paisa, direction, masked }: { label: string; paisa: number; direction?: MoneyDirection; masked: boolean }) {
  const t = useTheme();
  return (
    <View accessible style={[styles.sum, { gap: t.spacing.sm }]}>
      <Text variant="bodyRead" color="inkMuted" style={styles.flex}>{label}</Text>
      <Money paisa={paisa} direction={paisa === 0 ? 'out' : direction} masked={masked} />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  sum: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
