import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import type { Account } from '@/db/schema';
import { HoldToConfirm } from '@/features/profile/HoldToConfirm';
import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, applyKey } from '@/features/quick-add/amount';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { t as strings } from '@/i18n/en';
import { accountIcon } from '@/lib/accounts';
import { tickHaptic } from '@/lib/haptics';
import { formatMoney, maskedMoney } from '@/lib/money';
import {
  ACCOUNT_PALETTES,
  Button,
  Icon,
  Keypad,
  PressableScale,
  Text,
  accountGradients,
  motion,
  springs,
  useTheme,
  type AccountPalette,
  type IconName,
} from '@/ui';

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

/**
 * The card's colour: six gradients from the app's palette, and "Pick for me" to go back to
 * the automatic one. A tap changes the card at once (it cross-fades behind the sheet).
 */
export function ColourBody({
  account,
  current,
  picked,
  onPick,
  onClose,
}: {
  account: Account;
  /** What the card wears now, picked or automatic. */
  current: AccountPalette;
  /** True when you chose `current`, false when it is automatic. */
  picked: boolean;
  /** null goes back to automatic. */
  onPick: (palette: AccountPalette | null) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = strings.accountsScreen;
  const choose = (palette: AccountPalette | null) => {
    tickHaptic();
    onPick(palette);
  };
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={s.colourTitle(accountTitle(account))} onClose={onClose} />
      <View style={[styles.grid, { gap: t.spacing.sm }]}>
        {ACCOUNT_PALETTES.map((palette) => (
          <Swatch key={palette} palette={palette} selected={palette === current} onPress={() => choose(palette)} />
        ))}
      </View>
      <Text variant="meta" color="inkMuted" align="center">
        {s.colourText}
      </Text>
      <Button fullWidth variant="ghost" icon="Sparkles" label={s.colourAuto} disabled={!picked} onPress={() => choose(null)} />
    </View>
  );
}

function Swatch({ palette, selected, onPress }: { palette: AccountPalette; selected: boolean; onPress: () => void }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.set(reduceMotion ? (selected ? 1 : 0) : selected ? withSpring(1, springs.fluid) : withTiming(0, { duration: motion.fast }));
  }, [on, reduceMotion, selected]);
  const tick = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.6 + on.value * 0.4 }] }));
  const name = strings.accountsScreen.palettes[palette];
  const g = accountGradients[palette];
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={name}
      onPress={onPress}
      style={[styles.swatch, { borderRadius: t.radius.lg, minHeight: t.size.stat.minHeight * 0.8 }]}>
      <LinearGradient colors={g.card} start={t.gradient.start} end={t.gradient.end} style={[StyleSheet.absoluteFill, { borderRadius: t.radius.lg }]} />
      <LinearGradient
        colors={g.strip}
        start={t.gradient.start}
        end={t.gradient.end}
        style={[styles.band, { height: t.spacing.md, borderTopLeftRadius: t.radius.lg, borderTopRightRadius: t.radius.lg }]}
      />
      <View style={[styles.swatchBody, { padding: t.spacing.sm }]}>
        <Animated.View
          style={[
            styles.tile,
            styles.tick,
            { width: t.size.iconButton.sm * 0.75, height: t.size.iconButton.sm * 0.75, borderRadius: t.radius.full, backgroundColor: t.colors.mist },
            tick,
          ]}>
          <Icon name="Check" size={16} color="tileInk" />
        </Animated.View>
        <Text variant="label" color="mist" numberOfLines={1}>
          {name}
        </Text>
      </View>
    </PressableScale>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Three across, the gaps shared out.
  swatch: { flexBasis: '30%', flexGrow: 1, overflow: 'hidden' },
  band: { position: 'absolute', left: 0, right: 0, top: 0 },
  swatchBody: { flex: 1, justifyContent: 'space-between' },
  tick: { alignSelf: 'flex-end' },
});
