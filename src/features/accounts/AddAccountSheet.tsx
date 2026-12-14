import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useState } from 'react';
import { View } from 'react-native';

import type { AccountKind } from '@/db/schema';
import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { t as strings } from '@/i18n/en';
import { Button, SegmentedControl, type, useTheme } from '@/ui';
import { useFocusWhenOpen } from '@/ui/useFocusWhenOpen';

/** Name, kind and the last 4 digits; everything else fills in from payments. */
export function AddAccountBody({
  onSave,
  onClose,
}: {
  onSave: (input: { name: string; kind: AccountKind; last4: string | null }) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Exclude<AccountKind, 'cash'>>('bank');
  const [last4, setLast4] = useState('');
  const nameInput = useFocusWhenOpen();

  const field = [
    type.body,
    {
      color: t.colors.ink,
      backgroundColor: t.colors.surfaceSunken,
      borderRadius: t.radius.field,
      paddingHorizontal: t.spacing.md,
      minHeight: t.size.search,
      includeFontPadding: false,
    },
  ];
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={strings.accountsScreen.addTitle} onClose={onClose} />
      <BottomSheetTextInput
        ref={nameInput}
        value={name}
        onChangeText={setName}
        placeholder={strings.accountsScreen.namePlaceholder}
        placeholderTextColor={t.colors.inkSubtle}
        accessibilityLabel={strings.accountsScreen.namePlaceholder}
        style={field}
      />
      <SegmentedControl
        accessibilityLabel={strings.accountsScreen.kind}
        options={[
          { value: 'bank', label: strings.accountsScreen.bank },
          { value: 'wallet', label: strings.accountsScreen.wallet },
          { value: 'card', label: strings.accountsScreen.card },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind !== 'wallet' ? (
        <BottomSheetTextInput
          value={last4}
          onChangeText={(v) => setLast4(v.replace(/\D/g, '').slice(0, 4))}
          placeholder={strings.accountsScreen.last4Placeholder}
          placeholderTextColor={t.colors.inkSubtle}
          keyboardType="number-pad"
          accessibilityLabel={strings.accountsScreen.last4Placeholder}
          style={field}
        />
      ) : null}
      <Button
        label={strings.common.add}
        size="lg"
        fullWidth
        disabled={name.trim() === ''}
        onPress={() => onSave({ name, kind, last4: kind === 'wallet' ? null : last4 || null })}
      />
    </View>
  );
}
