import { Fragment } from 'react';
import { View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { SkeletonBar, SkeletonRow, useTheme } from '@/ui';

import { Divider } from './DayCard';

const ROWS = [0, 1, 2, 3, 4];

/** Screen 07, loading: one day header bar and a card of five skeleton rows. No spinner. */
export function TimelineSkeleton() {
  const t = useTheme();
  const h = t.size.dayHeader;
  return (
    <View accessible accessibilityLabel={strings.a11y.loading}>
      <View style={{ paddingTop: h.paddingTop, paddingBottom: h.paddingBottom, paddingHorizontal: h.paddingH }}>
        <SkeletonBar width={t.size.skeleton.header} height={t.size.skeleton.line1} />
      </View>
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
        {ROWS.map((i) => (
          <Fragment key={i}>
            {i > 0 ? <Divider /> : null}
            <SkeletonRow />
          </Fragment>
        ))}
      </View>
    </View>
  );
}
