import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Account } from '@/db/schema';
import { HoldToConfirm } from '@/features/profile/HoldToConfirm';
import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, applyKey } from '@/features/quick-add/amount';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { t as strings } from '@/i18n/en';
import { accountIcon } from '@/lib/accounts';
import { formatMoney, maskedMoney } from '@/lib/money';
import { Button, Icon, Keypad, Text, useTheme, type IconName } from '@/ui';

import { accountSubtitle, accountTitle, balanceSourceLabel } from './labels';
import type { AccountSummary } from './useAccounts';

/**
 * "Set balance": what is in the account right now. For a credit card it is the
 * amount you owe, saved as a negative balance.
 */
export function BalanceBody({
  summary,
  masked = false,
  onSave,
  onClose,
}: {
  summary: AccountSummary;
  masked?: boolean;
  onSave: (balance: number) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = strings.accountsScreen;
  const owed = summary.account.kind === 'card';
  const [text, setText] = useState('');
  const minor = amountPaisa(text);
  const name = accountTitle(summary.account);
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={owed ? s.owedTitle(name) : s.balanceTitle(name)} onClose={onClose} />
      <AmountDisplay text={text} received={false} />
      <Text variant="meta" color="inkMuted" align="center">
        {`${s.balanceNow(masked ? maskedMoney() : formatMoney(Math.abs(summary.balance), summary.balance < 0 ? 'reduce' : 'out'))} · ${balanceSourceLabel(summary)}`}
      </Text>
      <Keypad onKey={(key) => setText((current) => applyKey(current, key))} onClear={() => setText('')} />
      <Text variant="meta" color="inkMuted" align="center">{s.balanceNote}</Text>
      <Button
        size="lg"
        fullWidth
        disabled={text === ''}
        label={s.save(formatMoney(minor))}
        onPress={() => onSave(owed ? -minor : minor)}
      />
    </View>
  );
}

/** Picks the account `source` really is; same-bank accounts come first. */
export function MergeBody({
  source,
  candidates,
  onMerge,
  onClose,
}: {
  source: Account;
  candidates: readonly AccountSummary[];
  onMerge: (targetId: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = strings.accountsScreen;
  const [targetId, setTargetId] = useState<string | null>(null);
  const target = candidates.find((c) => c.account.id === targetId);
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={s.mergeTitle(accountTitle(source))} onClose={onClose} />
      <Text variant="bodyRead" color="inkMuted">{s.mergeText}</Text>
      <PickerCard flush>
        {candidates.map(({ account }) => (
          <PickerRow
            key={account.id}
            selected={account.id === targetId}
            leading={
              <View style={[styles.tile, { width: t.size.avatarPicker, height: t.size.avatarPicker, borderRadius: t.radius.avatarSquare, backgroundColor: t.colors.surfaceSunken }]}>
                <Icon name={accountIcon[account.kind]} size={20} color="inkMuted" />
              </View>
            }
            title={account.name}
            meta={accountSubtitle(account.kind, account.last4)}
            onPress={() => setTargetId(account.id)}
          />
        ))}
      </PickerCard>
      <Button
        size="lg"
        fullWidth
        disabled={!target}
        label={target ? s.mergeConfirm(accountTitle(target.account)) : s.merge}
        onPress={() => target && onMerge(target.account.id)}
      />
    </View>
  );
}

/** What else can be done with an account. Remove is last, and only opens the next sheet. */
export function MoreBody({
  account,
  onMerge,
  onRemove,
  onClose,
}: {
  account: Account;
  /** Absent when there is nothing to merge with. */
  onMerge?: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = strings.accountsScreen;
  const tile = (icon: IconName, danger = false) => (
    <View style={[styles.tile, { width: t.size.avatarPicker, height: t.size.avatarPicker, borderRadius: t.radius.avatarSquare, backgroundColor: danger ? t.colors.dangerSoft : t.colors.surfaceSunken }]}>
      <Icon name={icon} size={20} color={danger ? 'danger' : 'inkMuted'} />
    </View>
  );
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={accountTitle(account)} onClose={onClose} />
      <PickerCard flush>
        {[
          onMerge ? <PickerRow key="merge" leading={tile('ArrowLeftRight')} title={s.mergeRow} meta={s.mergeRowText} onPress={onMerge} /> : null,
          <PickerRow key="remove" leading={tile('Trash2', true)} title={s.remove} meta={s.removeRowText} onPress={onRemove} />,
        ]}
      </PickerCard>
    </View>
  );
}

/**
 * Says what goes and what stays. An account with payments is removed by holding the
 * button, so no stray tap can do it; an empty one only needs a tap.
 */
export function RemoveBody({
  summary,
  masked = false,
  onRemove,
  onClose,
}: {
  summary: AccountSummary;
  masked?: boolean;
  onRemove: () => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = strings.accountsScreen;
  const { account, balance, count } = summary;
  const owed = account.kind === 'card' && balance < 0;
  const amount = masked ? maskedMoney() : formatMoney(Math.abs(balance), balance < 0 && !owed ? 'reduce' : 'out');
  const facts: { icon: IconName; text: string }[] = [
    { icon: 'List', text: count > 0 ? s.removeKeeps(count) : s.removeEmpty },
    ...(balance !== 0 ? [{ icon: 'Wallet' as const, text: owed ? s.removeOwed(amount) : s.removeBalance(amount) }] : []),
    { icon: 'MessageSquareText', text: s.removeSms(account.institution ?? account.name) },
  ];
  return (
    <View style={{ gap: t.spacing.lg }}>
      <SheetTitle title={s.removeTitle(accountTitle(account))} onClose={onClose} />
      <View style={{ gap: t.spacing.sm }}>
        {facts.map((fact) => (
          <View key={fact.icon} style={[styles.fact, { gap: t.spacing.sm }]}>
            <Icon name={fact.icon} size={20} color="inkMuted" />
            <Text variant="bodyRead" color="inkMuted" style={styles.flex}>
              {fact.text}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ gap: t.spacing.xs }}>
        {count > 0 ? (
          <HoldToConfirm label={s.removeHold} holdingLabel={s.removeHolding} onConfirm={onRemove} />
        ) : (
          <Button fullWidth size="lg" variant="danger" label={s.remove} onPress={onRemove} />
        )}
        <Button fullWidth variant="ghost" label={s.keep} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fact: { flexDirection: 'row', alignItems: 'flex-start' },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
