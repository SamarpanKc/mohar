import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Account } from '@/db/schema';
import { track } from '@/lib/analytics';
import { describePayment } from '@/features/capture/live';
import { classifySms, dateFromText, type ParsedSms } from '@/features/onboarding/parseSms';
import { sameDayPayment, saveSms } from '@/features/onboarding/saveSms';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { useQuickAddData } from '@/features/quick-add/useQuickAddData';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { formatAccount } from '@/lib/accounts';
import { dayKey, formatFullDate } from '@/lib/calendar';
import { Button, Icon, IconButton, Text, type, useTheme } from '@/ui';

/** The account the person picked, or a bank they typed, applied to what was read. */
function withAccount(parsed: ParsedSms, account: Account | undefined, typed: string): ParsedSms {
  if (account) {
    return { ...parsed, institution: account.institution ?? account.name, last4: account.last4,
      accountKind: account.kind === 'cash' ? 'bank' : account.kind };
  }
  return typed.trim() ? { ...parsed, institution: typed.trim() } : parsed;
}

/**
 * Screen 27 Paste a message: the same reader as SMS capture, for a message copied
 * from anywhere. Only the parsed fields are saved, never the text.
 */
export default function PasteScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const s = strings.paste;
  const data = useQuickAddData();
  const [text, setText] = useState('');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [typedBank, setTypedBank] = useState('');
  const [day, setDay] = useState<Date | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const now = new Date();
  const result = text.trim() ? classifySms('', text, { pasted: true }) : null;
  const read = result && 'parsed' in result ? result.parsed : null;
  const needsBank = read !== null && read.institution === '';
  const account = data.accounts.find((a) => a.id === accountId);
  const payment = read ? withAccount(read, needsBank ? account : undefined, needsBank ? typedBank : '') : null;
  const when = day ?? (text ? dateFromText(text, now) : null) ?? now;
  // Today keeps the current time, so it sorts as the newest; another day sits at noon.
  const timestamp = dayKey(when) === dayKey(now) ? now.getTime()
    : new Date(when.getFullYear(), when.getMonth(), when.getDate(), 12).getTime();
  const ready = payment !== null && payment.institution !== '';
  const maybeSaved = ready && sameDayPayment(payment, timestamp);

  const shiftDay = (days: number) => {
    const next = new Date(when.getFullYear(), when.getMonth(), when.getDate() + days);
    if (next.getTime() <= now.getTime()) setDay(next);
  };
  const save = async () => {
    if (!payment || !ready || busy) return;
    setBusy(true); setNotice('');
    try {
      const added = await saveSms({ id: `paste:${Date.now()}`, sender: '', body: '', timestamp }, payment, 'import');
      track('payment_pasted', { direction: payment.direction, saved: added });
      if (added) router.back(); else setNotice(s.alreadySaved);
    } catch {
      setNotice(strings.captureImport.failed);
    } finally {
      setBusy(false);
    }
  };

  const field = [type.body, { color: t.colors.ink, backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.field,
    paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, minHeight: t.size.search, includeFontPadding: false }];

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: t.colors.surface }]} behavior="padding">
      <TopBar variant="detail" title={s.title} />
      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: t.spacing.md, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.md }}>
        <Text variant="bodyRead" color="inkMuted">{s.intro}</Text>
        <TextInput value={text} onChangeText={(v) => { setText(v); setDay(null); setNotice(''); }} placeholder={s.placeholder}
          placeholderTextColor={t.colors.inkSubtle} multiline textAlignVertical="top" accessibilityLabel={s.title}
          style={[field, styles.message]} />
        <View style={[styles.row, { gap: t.spacing.xs }]}>
          <Icon name="ShieldCheck" size={16} color="moneyIn" />
          <Text variant="meta" color="moneyIn" style={styles.flex}>{s.privacy}</Text>
        </View>

        {result && !read ? (
          <View style={{ gap: t.spacing.sm }}>
            <Text variant="titleSection">{s.cantRead}</Text>
            <Text variant="bodyRead" color="inkMuted">{s.cantReadText}</Text>
            <Button variant="secondary" icon="Plus" label={s.addByHand} onPress={() => router.replace('/add')} />
          </View>
        ) : null}

        {payment ? (
          <View style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xs }}>
            <Text variant="titleSection" accessibilityLiveRegion="polite">{describePayment(payment)}</Text>
            {payment.institution ? (
              <Text variant="meta" color="inkMuted">
                {formatAccount({ name: payment.institution, kind: payment.accountKind, last4: payment.last4 })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {needsBank ? (
          <View style={{ gap: t.spacing.sm }}>
            <Text variant="labelStrong">{s.whichBank}</Text>
            <PickerCard>
              {data.accounts.filter((a) => a.kind !== 'cash').map((a) => (
                <PickerRow key={a.id} title={formatAccount(a)} selected={a.id === accountId}
                  onPress={() => { setAccountId(a.id); setTypedBank(''); }} />
              ))}
            </PickerCard>
            <TextInput value={typedBank} onChangeText={(v) => { setTypedBank(v); setAccountId(null); }} placeholder={s.otherBank}
              placeholderTextColor={t.colors.inkSubtle} accessibilityLabel={s.otherBank} style={field} />
          </View>
        ) : null}

        {payment ? (
          <View style={{ gap: t.spacing.xs }}>
            <Text variant="labelStrong">{s.date}</Text>
            <View style={[styles.row, { gap: t.spacing.xs }]}>
              <IconButton variant="surface" icon="ChevronLeft" accessibilityLabel={strings.a11y.previousDay} onPress={() => shiftDay(-1)} />
              <Text variant="bodyRead" align="center" style={styles.flex}>{formatFullDate(when)}</Text>
              <IconButton variant="surface" icon="ChevronRight" accessibilityLabel={strings.a11y.nextDay}
                disabled={dayKey(when) === dayKey(now)} onPress={() => shiftDay(1)} />
            </View>
            <Text variant="meta" color="inkMuted">{s.dateHint}</Text>
          </View>
        ) : null}

        {maybeSaved ? <Text variant="bodyRead" color="attention">{s.maybeSaved}</Text> : null}
        {notice ? <Text variant="bodyRead" color="danger" accessibilityLiveRegion="polite">{notice}</Text> : null}
        {payment ? (
          <Button fullWidth size="lg" disabled={!ready || busy} label={maybeSaved ? s.saveAnyway : s.save} onPress={() => void save()} />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  message: { minHeight: 140 },
});
