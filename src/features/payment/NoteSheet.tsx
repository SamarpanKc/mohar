import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useState } from 'react';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { t as strings } from '@/i18n/en';
import { Button, type, useTheme } from '@/ui';
import { useFocusWhenOpen } from '@/ui/useFocusWhenOpen';

/** A one-field editor used inside a Sheet (note, names). */
export function TextFieldSheetBody({
  title,
  initial,
  placeholder,
  multiline = false,
  onSave,
  onClose,
}: {
  title: string;
  initial: string;
  placeholder: string;
  multiline?: boolean;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const [value, setValue] = useState(initial);
  const input = useFocusWhenOpen();
  return (
    <>
      <SheetTitle title={title} onClose={onClose} />
      <BottomSheetTextInput
        ref={input}
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={t.colors.inkSubtle}
        multiline={multiline}
        returnKeyType={multiline ? 'default' : 'done'}
        onSubmitEditing={multiline ? undefined : () => onSave(value)}
        accessibilityLabel={title}
        style={[
          type.body,
          {
            color: t.colors.ink,
            backgroundColor: t.colors.surfaceSunken,
            borderRadius: t.radius.field,
            paddingHorizontal: t.spacing.md,
            paddingVertical: t.spacing.sm,
            minHeight: multiline ? t.size.button.lg * 2 : t.size.search,
            textAlignVertical: multiline ? 'top' : 'center',
            includeFontPadding: false,
          },
        ]}
      />
      <Button label={strings.common.save} size="lg" fullWidth onPress={() => onSave(value)} />
    </>
  );
}
