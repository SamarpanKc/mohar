import { useState } from 'react';
import { View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { AmountDisplay } from '@/features/quick-add/AmountDisplay';
import { amountPaisa, amountText, applyKey } from '@/features/quick-add/amount';
import { t as strings } from '@/i18n/en';
import { formatMoney } from '@/lib/money';
import { Button, Keypad, useTheme } from '@/ui';

/** Corrects a payment's amount. The first digit replaces the old amount; delete edits it. */
export function AmountSheetBody({ initial, received, onSave, onClose }: {
  initial: number;
  received: boolean;
  onSave: (amount: number) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const [text, setText] = useState(() => amountText(initial));
  const [touched, setTouched] = useState(false);
  const minor = amountPaisa(text);
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={strings.payment.amount} onClose={onClose} />
      <AmountDisplay text={text} received={received} />
      <Keypad
        onKey={(key) => {
          setText((current) => applyKey(touched || key === 'del' ? current : '', key));
          setTouched(true);
        }}
        onClear={() => {
          setText('');
          setTouched(true);
        }}
      />
      <Button
        size="lg"
        fullWidth
        disabled={minor <= 0 || minor === initial}
        label={strings.quickAdd.save(formatMoney(minor, received ? 'in' : 'out'))}
        onPress={() => onSave(minor)}
      />
    </View>
  );
}
