import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Account } from '@/db/schema';
import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, applyKey } from '@/features/quick-add/amount';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { t as strings } from '@/i18n/en';
import { accountIcon } from '@/lib/accounts';
import { formatMoney, maskedMoney } from '@/lib/money';
import { Button, Icon, Keypad, Text, useTheme } from '@/ui';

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

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
