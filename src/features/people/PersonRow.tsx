import { Pressable, StyleSheet, View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { formatShortDate } from '@/lib/calendar';
import { dayFromKey } from '@/features/people/ledger';
import { formatMoney } from '@/lib/money';
import { Avatar, Money, Text, useTheme } from '@/ui';

import { ledgerVerb, type PersonSummary } from './usePeople';

function describe(summary: PersonSummary): string | null {
  const latest = summary.entries[0];
  if (!latest) return null;
  const date = formatShortDate(new Date(latest.occurredAt));
  const label = latest.note || latest.txnNote;
  if (summary.balance === 0) return [label, strings.peopleScreen.settledOn(date)].filter(Boolean).join(' · ');
  const verb = ledgerVerb(latest.kind, latest.amount);
  const what =
    label ??
    (verb === 'lent'
      ? strings.peopleScreen.lentOn(date)
      : verb === 'borrowed'
        ? strings.peopleScreen.borrowedOn(date)
        : strings.peopleScreen.paidBackOn(date));
  const parts = [what];
  if (label) parts.push(date);
  if (latest.account) parts.push(latest.account);
  if (summary.dueOn) parts.push(strings.peopleScreen.dueOn(formatShortDate(dayFromKey(summary.dueOn))));
  return parts.join(' · ');
}

/** Screen 15 row: who, what it was, and where the balance stands. */
export function PersonRow({ summary, masked, onPress }: { summary: PersonSummary; masked: boolean; onPress: () => void }) {
  const t = useTheme();
  const { person, balance } = summary;
  const meta = describe(summary);
  const owesYou = balance > 0;
  const settled = balance === 0;
  const standing = settled ? strings.peopleScreen.settledTag : owesYou ? strings.peopleScreen.owesYouTag : strings.peopleScreen.youOweTag;
  const spoken = settled ? standing : `${standing} ${masked ? strings.a11y.amountHidden : formatMoney(Math.abs(balance))}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[person.name, spoken, meta].filter(Boolean).join(', ')}
      onPress={onPress}
      android_ripple={{ color: t.colors.surfaceSunken }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: t.size.rowMinHeight,
          paddingVertical: t.size.row.paddingV,
          paddingHorizontal: t.size.row.paddingH,
          gap: t.spacing.smd,
        },
        pressed ? { backgroundColor: t.colors.surfaceSunken } : null,
      ]}>
      <Avatar kind="person" name={person.name} hue={person.hue ?? 'sky'} />
      <View style={[styles.middle, { gap: t.size.gap.tight }]}>
        <Text variant="body" numberOfLines={1}>
          {person.name}
        </Text>
        {meta ? (
          <Text variant="meta" color="inkMuted" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <View style={[styles.end, { gap: t.size.gap.hair }]}>
        <Text variant="captionCaps" color={settled ? 'inkSubtle' : owesYou ? 'moneyIn' : 'inkSubtle'}>
          {standing}
        </Text>
        {settled ? null : <Money paisa={Math.abs(balance)} size="row" tone={owesYou ? 'moneyIn' : 'ink'} masked={masked} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1 },
  end: { alignItems: 'flex-end' },
});
