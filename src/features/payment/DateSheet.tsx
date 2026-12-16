import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { t as strings } from '@/i18n/en';
import { addDays, dayKey, formatDayHeader, formatWeekdayShort, monthRange, startOfWeek } from '@/lib/calendar';
import { tickHaptic } from '@/lib/haptics';
import { Button, IconButton, Text, useTheme } from '@/ui';

const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

/** Moves a payment to another day, in the calendar you use. The time of day stays; future days are off. */
export function DateSheetBody({ initial, onSave, onClose }: {
  initial: Date;
  onSave: (date: Date) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const now = new Date();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState(initial);
  const month = monthRange(initial, offset);
  const days: Date[] = [];
  for (let day = month.start; day < month.end; day = addDays(day, 1)) days.push(day);
  const cells: (Date | null)[] = [...Array.from({ length: month.start.getDay() }, () => null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const sunday = startOfWeek(now);
  const changed = dayKey(picked) !== dayKey(initial);

  const save = () => {
    const next = new Date(picked.getFullYear(), picked.getMonth(), picked.getDate(), initial.getHours(), initial.getMinutes(), initial.getSeconds());
    // Moved to today with a later time of day: it can't be in the future.
    onSave(next > now ? now : next);
  };

  return (
    <View style={{ gap: t.spacing.md }}>
      <SheetTitle title={strings.payment.date} onClose={onClose} />
      <View style={[styles.row, { gap: t.spacing.xs }]}>
        <IconButton icon="ChevronLeft" variant="ghost" accessibilityLabel={strings.payment.previousMonth} onPress={() => setOffset((o) => o - 1)} />
        <Text variant="labelStrong" align="center" style={styles.flex} accessibilityLiveRegion="polite">
          {month.label}
        </Text>
        <IconButton
          icon="ChevronRight"
          variant="ghost"
          disabled={month.end > now}
          accessibilityLabel={strings.payment.nextMonth}
          onPress={() => setOffset((o) => o + 1)}
        />
      </View>
      <View>
        <View style={styles.row}>
          {WEEK.map((i) => (
            <Text key={i} variant="metaSm" color="inkSubtle" align="center" numberOfLines={1} style={styles.flex}>
              {formatWeekdayShort(addDays(sunday, i))}
            </Text>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={styles.row}>
            {week.map((day, i) => {
              if (!day) return <View key={i} style={styles.flex} />;
              const selected = dayKey(day) === dayKey(picked);
              const future = day > now;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={formatDayHeader(day, now)}
                  accessibilityState={{ selected, disabled: future }}
                  disabled={future}
                  onPress={() => {
                    tickHaptic();
                    setPicked(day);
                  }}
                  style={[styles.flex, styles.cell, { height: t.size.touch }]}>
                  <View
                    style={[
                      styles.cell,
                      {
                        width: t.size.iconButton.md,
                        height: t.size.iconButton.md,
                        borderRadius: t.radius.full,
                        backgroundColor: selected ? t.colors.brand : 'transparent',
                      },
                    ]}>
                    {/* Months start at day 1 in both calendars. */}
                    <Text
                      variant="body"
                      tabular
                      color={selected ? 'onBrand' : future ? 'inkSubtle' : dayKey(day) === dayKey(now) ? 'brandText' : 'ink'}
                      style={future ? styles.off : undefined}>
                      {days.indexOf(day) + 1}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Button size="lg" fullWidth disabled={!changed} label={changed ? strings.payment.moveTo(formatDayHeader(picked, now)) : strings.common.save} onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  cell: { alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.5 },
});
