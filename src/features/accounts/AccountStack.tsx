import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AccountKind } from '@/db/schema';
import { t as strings } from '@/i18n/en';
import { accountIcon } from '@/lib/accounts';
import { Button, Icon, Money, Text, useTheme, type ColorToken } from '@/ui';

import { balanceSourceLabel, accountSubtitle as subtitle } from './labels';
import { timeAgo, type AccountSummary } from './useAccounts';

const stripHue: Record<AccountKind, ColorToken> = {
  cash: 'hueMint',
  wallet: 'hueCoral',
  bank: 'hueSky',
  card: 'hueAmber',
};

/**
 * Screen 22: the other accounts as coloured strips stacked above the selected
 * one, which is the primary card in the brand gradient (its second and last use).
 */
export function AccountStack({
  accounts,
  selectedId,
  onSelect,
  masked,
  onSetBalance,
  onMerge,
}: {
  accounts: readonly AccountSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  masked: boolean;
  onSetBalance: (id: string) => void;
  /** Absent when there is nothing to merge with. */
  onMerge?: (id: string) => void;
}) {
  const t = useTheme();
  const selected = accounts.find((a) => a.account.id === selectedId) ?? accounts[0];
  if (!selected) return null;
  const others = accounts.filter((a) => a !== selected);
  const now = new Date();
  const strip = t.size.accountStrip;

  return (
    <View>
      {others.map((a, i) => (
        <Pressable
          key={a.account.id}
          accessibilityRole="button"
          accessibilityLabel={a.account.name}
          onPress={() => onSelect(a.account.id)}
          style={[
            styles.strip,
            {
              height: strip.height,
              marginTop: i === 0 ? 0 : -strip.overlap,
              borderRadius: t.radius.xl,
              paddingHorizontal: t.spacing.lg,
              paddingTop: t.spacing.sm,
              backgroundColor: t.colors[stripHue[a.account.kind]],
            },
            i === 0 ? null : t.shadow.shadowStack,
          ]}>
          <View style={styles.flex}>
            <Text variant="titleSection" color="tileInk" numberOfLines={1}>
              {a.account.name}
            </Text>
            <Text variant="micro" color="tileInk" numberOfLines={1}>
              {subtitle(a.account.kind, a.account.last4)}
            </Text>
          </View>
          <Money paisa={Math.abs(a.balance)} size="card" tone="tileInk" masked={masked} direction={a.balance < 0 ? 'reduce' : 'out'} />
        </Pressable>
      ))}

      <LinearGradient
        colors={t.gradient.colors}
        start={t.gradient.start}
        end={t.gradient.end}
        style={[
          {
            marginTop: others.length > 0 ? -strip.overlap : 0,
            borderRadius: t.radius.xl,
            padding: t.spacing.lg,
            gap: t.spacing.md,
          },
          others.length > 0 ? t.shadow.shadowStack : null,
        ]}>
        <View style={[styles.row, { gap: t.spacing.sm }]}>
          <View style={[styles.tile, { width: t.size.nudgeTile, height: t.size.nudgeTile, borderRadius: t.radius.md, backgroundColor: t.colors.scrimLight }]}>
            <Icon name={accountIcon[selected.account.kind]} size={22} color="mist" />
          </View>
          <View style={styles.flex}>
            <Text variant="titleSheet" color="mist" numberOfLines={1}>
              {selected.account.institution ?? selected.account.name}
            </Text>
            <Text variant="chip" color="mist" numberOfLines={1}>
              {subtitle(selected.account.kind, selected.account.last4)}
            </Text>
          </View>
        </View>
        <View style={{ gap: t.size.gap.hair }}>
          <Text variant="chip" color="mist">
            {strings.accountsScreen.balance}
          </Text>
          <Money paisa={Math.abs(selected.balance)} size="hero" tone="mist" masked={masked} direction={selected.balance < 0 ? 'reduce' : 'out'} />
          <Text variant="chip" color="mist" numberOfLines={2}>
            {balanceSourceLabel(selected, now)}
          </Text>
        </View>
        <View style={[styles.row, { gap: t.spacing.xs }]}>
          <Button variant="glass" size="sm" icon="Pencil" label={strings.accountsScreen.setBalance} onPress={() => onSetBalance(selected.account.id)} />
          {onMerge && selected.account.kind !== 'cash' ? (
            <Button variant="glass" size="sm" icon="ArrowLeftRight" label={strings.accountsScreen.merge} onPress={() => onMerge(selected.account.id)} />
          ) : null}
        </View>
        <View style={[styles.row, styles.between, { borderTopWidth: t.size.hairline, borderTopColor: t.colors.scrimLight, paddingTop: t.spacing.sm, gap: t.spacing.sm }]}>
          <View style={[styles.row, { gap: t.spacing.sm }]}>
            <Text variant="metaStrong" color="mist">
              <Money paisa={selected.monthOut} size="sm" tone="mist" masked={masked} />
              {strings.accountsScreen.out}
            </Text>
            <Text variant="metaStrong" color="mist">
              <Money paisa={selected.monthIn} size="sm" direction="in" tone="spark" masked={masked} />
              {strings.accountsScreen.in}
            </Text>
          </View>
          {selected.lastActivity ? (
            <Text variant="metaStrong" color="mist">
              {timeAgo(selected.lastActivity, now, strings.time)}
            </Text>
          ) : null}
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  strip: { flexDirection: 'row', alignItems: 'flex-start' },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
