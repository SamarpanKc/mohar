import { View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { t as strings } from '@/i18n/en';
import { monthRange } from '@/lib/calendar';
import { Icon, useTheme } from '@/ui';

const MONTHS_BACK = 12;

/** The last twelve months, newest first. `offset` 0 is this month. */
export function MonthPicker({ offset, onPick, onClose }: { offset: number; onPick: (offset: number) => void; onClose: () => void }) {
  const t = useTheme();
  const now = new Date();
  const options = Array.from({ length: MONTHS_BACK }, (_, i) => ({ offset: -i, label: monthRange(now, -i).label }));
  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={strings.monthScreen.pickMonth} onClose={onClose} />
      <PickerCard flush>
        {options.map((o) => (
          <PickerRow
            key={o.offset}
            leading={<Icon name="Calendar" size={20} color="inkMuted" />}
            title={o.label}
            selected={o.offset === offset}
            onPress={() => onPick(o.offset)}
          />
        ))}
      </PickerCard>
    </View>
  );
}
