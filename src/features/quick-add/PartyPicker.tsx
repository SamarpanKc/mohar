import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Category, Counterparty } from '@/db/schema';
import { t as strings } from '@/i18n/en';
import { Avatar, Icon, IconButton, Text, toIconName, type, useTheme } from '@/ui';
import { useFocusWhenOpen } from '@/ui/useFocusWhenOpen';

import { ActionTile, PickerCard, PickerRow } from './PickerList';
import type { PartyChoice } from './save';

const RECENT_COUNT = 8;
const MATCH_COUNT = 12;

export type PartyPickerProps = {
  received: boolean;
  parties: readonly Counterparty[];
  /** Party ids, most recently used first. */
  recentIds: readonly string[];
  lastCategory: ReadonlyMap<string, Category>;
  selected: PartyChoice | null;
  onPick: (party: PartyChoice) => void;
  onClose: () => void;
  /** Lend or borrow: people only, and "Add … as a new person" is the one way to add. */
  peopleOnly?: boolean;
  /** A second line for a row in place of the usual one (a person's balance). */
  meta?: (party: Counterparty) => string | null;
};

function matches(party: Counterparty, query: string): boolean {
  const q = query.toLocaleLowerCase();
  return (
    party.name.toLocaleLowerCase().includes(q) ||
    party.aliases.some((alias) => alias.toLocaleLowerCase().includes(q))
  );
}

/** Screen 10: search, matching people and merchants, then add as new. */
export function PartyPicker({
  received,
  parties: allParties,
  recentIds,
  lastCategory,
  selected,
  onPick,
  onClose,
  peopleOnly = false,
  meta,
}: PartyPickerProps) {
  const t = useTheme();
  const [query, setQuery] = useState('');
  const text = query.trim();
  const input = useFocusWhenOpen();
  const parties = peopleOnly ? allParties.filter((p) => p.kind === 'person') : allParties;

  const recentUsed = recentIds
    .map((id) => parties.find((p) => p.id === id))
    .filter((p): p is Counterparty => p !== undefined);
  // People you have never paid still show, after the ones you have.
  const recent = (peopleOnly ? [...recentUsed, ...parties.filter((p) => !recentUsed.includes(p))] : recentUsed).slice(0, RECENT_COUNT);
  const shown = text ? parties.filter((p) => matches(p, text)).slice(0, MATCH_COUNT) : recent;
  const exact = parties.some((p) => p.name.toLocaleLowerCase() === text.toLocaleLowerCase());
  const selectedId = selected?.kind === 'existing' ? selected.id : null;

  const metaFor = (p: Counterparty) => {
    if (meta) return meta(p);
    const cat = lastCategory.get(p.id)?.name;
    return [cat, p.kind === 'person' ? strings.partyPicker.person : null].filter(Boolean).join(' · ') || null;
  };

  return (
    <View style={{ gap: t.spacing.md }}>
      <View style={[styles.row, { gap: t.spacing.xs }]}>
        <IconButton icon="X" accessibilityLabel={strings.a11y.close} onPress={onClose} />
        <Text variant="titleSection" align="center" style={styles.flex} accessibilityRole="header">
          {peopleOnly ? strings.partyPicker.titleWho : received ? strings.partyPicker.titleFrom : strings.partyPicker.titleTo}
        </Text>
        <View style={{ width: t.size.iconButton.md }} />
      </View>

      <View
        style={[
          styles.row,
          {
            height: t.size.search,
            borderRadius: t.radius.full,
            backgroundColor: t.colors.surfaceSunken,
            paddingHorizontal: t.spacing.md,
            gap: t.spacing.sm,
          },
        ]}>
        <Icon name="Search" size={18} color="inkSubtle" />
        <BottomSheetTextInput
          ref={input}
          value={query}
          onChangeText={setQuery}
          placeholder={peopleOnly ? strings.partyPicker.searchPeople : strings.partyPicker.search}
          placeholderTextColor={t.colors.inkSubtle}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="done"
          accessibilityLabel={peopleOnly ? strings.partyPicker.searchPeople : strings.partyPicker.search}
          style={[type.body, styles.flex, { color: t.colors.ink, includeFontPadding: false }]}
        />
      </View>

      {shown.length > 0 ? (
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="eyebrow" color="inkSubtle">
            {text ? strings.partyPicker.matches : strings.partyPicker.recent}
          </Text>
          <PickerCard flush>
            {shown.map((p) => (
              <PickerRow
                key={p.id}
                selected={p.id === selectedId}
                leading={
                  p.kind === 'person' ? (
                    <Avatar kind="person" name={p.name} hue={p.hue ?? 'sky'} size={t.size.avatarPicker} />
                  ) : (
                    <Avatar
                      kind="merchant"
                      name={p.name}
                      size={t.size.avatarPicker}
                      icon={toIconName(lastCategory.get(p.id)?.icon)}
                    />
                  )
                }
                title={p.name}
                meta={metaFor(p)}
                onPress={() => onPick({ kind: 'existing', id: p.id, name: p.name, partyKind: p.kind })}
              />
            ))}
          </PickerCard>
        </View>
      ) : !text ? (
        <Text variant="bodyRead" color="inkMuted">
          {peopleOnly ? strings.partyPicker.emptyPeople : strings.partyPicker.empty}
        </Text>
      ) : null}

      {text && !exact ? (
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="eyebrow" color="inkSubtle">
            {strings.partyPicker.new}
          </Text>
          {peopleOnly ? (
            <PickerCard flush>
              <PickerRow
                leading={<ActionTile icon="UserPlus" />}
                title={strings.partyPicker.addNewPerson(text)}
                onPress={() => onPick({ kind: 'new', name: text, partyKind: 'person' })}
              />
            </PickerCard>
          ) : (
            <PickerCard flush>
              <PickerRow
                leading={<ActionTile icon="Plus" />}
                title={strings.partyPicker.addMerchant(text)}
                onPress={() => onPick({ kind: 'new', name: text, partyKind: 'merchant' })}
              />
              <PickerRow
                leading={<ActionTile icon="UserPlus" />}
                title={strings.partyPicker.addPerson(text)}
                meta={strings.partyPicker.personHint}
                onPress={() => onPick({ kind: 'new', name: text, partyKind: 'person' })}
              />
            </PickerCard>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
