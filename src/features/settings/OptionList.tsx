import { View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { Text, useTheme } from '@/ui';

export type Option<V extends string> = { value: V; label: string; meta?: string | null; leading?: string };

/** A titled list of choices with a check on the current one. */
export function OptionList<V extends string>({
  title,
  options,
  value,
  onPick,
  onClose,
}: {
  title: string;
  options: readonly Option<V>[];
  value: V;
  onPick: (value: V) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={title} onClose={onClose} />
      <PickerCard flush>
        {options.map((o) => (
          <PickerRow
            key={o.value}
            leading={
              o.leading ? (
                <View
                  style={{
                    width: t.size.avatarPicker,
                    height: t.size.avatarPicker,
                    borderRadius: t.radius.avatarSquare,
                    backgroundColor: t.colors.surfaceSunken,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text variant="label" maxFontSizeMultiplier={1.2} numberOfLines={1}>
                    {o.leading}
                  </Text>
                </View>
              ) : null
            }
            title={o.label}
            meta={o.meta}
            selected={o.value === value}
            onPress={() => onPick(o.value)}
          />
        ))}
      </PickerCard>
    </View>
  );
}
