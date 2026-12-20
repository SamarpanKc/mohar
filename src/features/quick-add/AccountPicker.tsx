import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Account } from '@/db/schema';
import { t as strings } from '@/i18n/en';
import { accountIcon, formatAccount } from '@/lib/accounts';
import { Icon, IconButton, Text, useTheme } from '@/ui';

import { PickerCard, PickerRow } from './PickerList';

export type AccountPickerProps = {
  received: boolean;
  accounts: readonly Account[];
  selectedId: string | null;
  onPick: (account: Account) => void;
  onClose: () => void;
  /** More choices under the accounts (Lend or borrow: "Just keep a note"). */
  footer?: ReactNode;
};

export function AccountPicker({ received, accounts, selectedId, onPick, onClose, footer }: AccountPickerProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={received ? strings.accountPicker.titleReceived : strings.accountPicker.title} onClose={onClose} />
      <PickerCard flush>
        {accounts.map((a) => (
          <PickerRow
            key={a.id}
            selected={a.id === selectedId}
            leading={
              <View
                style={[
                  styles.tile,
                  {
                    width: t.size.avatarPicker,
                    height: t.size.avatarPicker,
                    borderRadius: t.radius.avatarSquare,
                    backgroundColor: t.colors.surfaceSunken,
                  },
                ]}>
                <Icon name={accountIcon[a.kind]} size={20} color="inkMuted" />
              </View>
            }
            title={formatAccount(a)}
            meta={a.institution && a.institution !== a.name ? a.institution : null}
            onPress={() => onPick(a)}
          />
        ))}
      </PickerCard>
      {footer}
    </View>
  );
}

/** Spec §5 Sheet title row: titleSheet + close IconButton sm. */
export function SheetTitle({ title, onClose }: { title: string; onClose: () => void }) {
  const t = useTheme();
  return (
    <View style={[styles.title, { gap: t.spacing.xs }]}>
      <Text variant="titleSheet" accessibilityRole="header" style={styles.flex}>
        {title}
      </Text>
      <IconButton icon="X" size="sm" variant="surface" accessibilityLabel={strings.a11y.close} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  title: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
