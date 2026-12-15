import { router } from 'expo-router';
import { Fragment } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/ui';

import { useHighlightedId } from './highlight';
import type { TimelineRow } from './queries';
import { TransactionRow } from './TransactionRow';

/** A day's rows, either plain on the timeline background or inside a raised card. */
export function DayCard({ rows, masked, plain = false }: { rows: readonly TimelineRow[]; masked: boolean; plain?: boolean }) {
  const t = useTheme();
  const highlightedId = useHighlightedId();
  return (
    <View
      style={
        plain
          ? undefined
          : {
              backgroundColor: t.colors.surfaceRaised,
              borderRadius: t.radius.xl,
              paddingVertical: t.size.dayCardPaddingV,
              overflow: 'hidden',
            }
      }>
      {rows.map((row, i) => (
        <Fragment key={row.id}>
          {i > 0 ? <Divider plain={plain} /> : null}
          <TransactionRow
            row={row}
            masked={masked}
            compact={plain}
            highlighted={row.id === highlightedId}
            onPress={() => router.push(`/payment/${row.id}`)}
            onAddName={() => router.push({ pathname: '/payment/[id]', params: { id: row.id, edit: 'payee' } })}
          />
        </Fragment>
      ))}
    </View>
  );
}

export function Divider({ plain = false }: { plain?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{
        height: t.size.hairline,
        marginLeft: plain ? t.size.plainRow.dividerInset : t.size.row.dividerInset,
        marginRight: plain ? t.size.plainRow.paddingH : t.size.row.paddingH,
        backgroundColor: t.colors.line,
      }}
    />
  );
}
