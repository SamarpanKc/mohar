import { router } from 'expo-router';
import { Fragment } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/ui';

import { useHighlightedId } from './highlight';
import type { TimelineRow } from './queries';
import { TransactionRow } from './TransactionRow';

/** The card a day's rows sit in, with dividers between rows only. */
export function DayCard({ rows, masked }: { rows: readonly TimelineRow[]; masked: boolean }) {
  const t = useTheme();
  const highlightedId = useHighlightedId();
  return (
    <View
      style={[
        {
          backgroundColor: t.colors.surfaceRaised,
          borderRadius: t.radius.xl,
          paddingVertical: t.size.dayCardPaddingV,
          overflow: 'hidden',
        },
        t.shadow.shadowSm,
      ]}>
      {rows.map((row, i) => (
        <Fragment key={row.id}>
          {i > 0 ? <Divider /> : null}
          <TransactionRow row={row} masked={masked} highlighted={row.id === highlightedId} onPress={() => router.push(`/payment/${row.id}`)} />
        </Fragment>
      ))}
    </View>
  );
}

export function Divider() {
  const t = useTheme();
  return (
    <View
      style={{
        height: t.size.hairline,
        marginLeft: t.size.row.dividerInset,
        marginRight: t.size.row.paddingH,
        backgroundColor: t.colors.line,
      }}
    />
  );
}
