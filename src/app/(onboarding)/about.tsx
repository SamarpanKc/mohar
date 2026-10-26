import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  PROFESSIONS, asksProfession, birthDateFrom, birthFields, cleanProfessionOther, incomeBands, skipsSms,
  type Goal, type IncomeBand, type LifeStage, type MoneyKind, type Profession,
} from '@/features/about/answers';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { t as strings } from '@/i18n/en';
import { updateSettings, useSettings } from '@/lib/settings';
import { pushAboutYou } from '@/sync/profile';
import { Button, Chip, Icon, SegmentedControl, Text, type, useTheme } from '@/ui';

const STAGES: LifeStage[] = ['student', 'working', 'self_employed', 'other'];
const GOALS: Goal[] = ['track', 'save', 'split', 'shop'];
const KINDS: MoneyKind[] = ['bank', 'wallet', 'cash', 'card'];

/**
 * "About you": date of birth, status, goal, money used and an optional income
 * band, one per page. `from=existing` is the one-time ask for people who set up
 * Mohar before these questions existed; it returns to the timeline.
 */
export default function AboutScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const from = useLocalSearchParams<{ from?: string }>().from;
  const existing = from === 'existing';
  // From Profile: the same pages, filled with your answers; saving goes back.
  const editing = from === 'edit';
  const settings = useSettings();
  const { currency } = settings;
  const s = strings.about;
  const bands = incomeBands(currency);
  const total = bands ? 5 : 4;

  const startCalendar: 'bs' | 'ad' = currency === 'NPR' ? 'bs' : 'ad';
  const saved = editing ? birthFields(settings.birthDate, startCalendar) : { day: '', month: '', year: '' };
  const [page, setPage] = useState(0);
  const [calendar, setCalendar] = useState<'bs' | 'ad'>(startCalendar);
  const [day, setDay] = useState(saved.day);
  const [month, setMonth] = useState(saved.month);
  const [year, setYear] = useState(saved.year);
  const [stage, setStage] = useState<LifeStage | null>(editing && settings.lifeStage ? settings.lifeStage : null);
  const [goal, setGoal] = useState<Goal | null>(editing && settings.goal ? settings.goal : null);
  const [kinds, setKinds] = useState<MoneyKind[]>(editing ? settings.moneyKinds : []);
  const [income, setIncome] = useState<IncomeBand | null>(editing && settings.incomeBand ? settings.incomeBand : null);
  const [profession, setProfession] = useState<Profession | null>(editing && settings.profession ? settings.profession : null);
  const [professionOther, setProfessionOther] = useState(editing ? settings.professionOther : '');
  // Switching BS/AD keeps the same day: the fields are rewritten in the other calendar.
  const switchCalendar = (next: 'bs' | 'ad') => {
    const current = year.length === 4 && month && day
      ? birthDateFrom({ calendar, year: Number(year), month: Number(month), day: Number(day) }, new Date()) : null;
    setCalendar(next);
    if (current?.ok) {
      const fields = birthFields(current.iso, next);
      setDay(fields.day); setMonth(fields.month); setYear(fields.year);
    }
  };
  // Finishing routes on; a second tap must not start the SMS step twice.
  const [busy, setBusy] = useState(false);

  const birth = year.length === 4 && month && day
    ? birthDateFrom({ calendar, year: Number(year), month: Number(month), day: Number(day) }, new Date())
    : null;
  const valid = [birth?.ok === true, stage !== null, goal !== null, kinds.length > 0, true][page];

  // Income is optional: Skip finishes with "prefer not to say".
  const finish = async (incomeChoice: IncomeBand | null = income) => {
    if (busy || !birth?.ok || !stage || !goal) return;
    setBusy(true);
    await updateSettings({
      birthDate: birth.iso, lifeStage: stage, goal, moneyKinds: kinds,
      incomeBand: incomeChoice ?? 'none', aboutAnsweredAt: new Date().toISOString(),
      // Field of work only for people who work; "Other" keeps what they typed.
      profession: asksProfession(stage) ? profession ?? '' : '',
      professionOther: asksProfession(stage) && profession === 'other' ? cleanProfessionOther(professionOther) : '',
    });
    void pushAboutYou();
    if (editing) router.back();
    else if (existing) router.replace('/(tabs)');
    else if (skipsSms(kinds)) {
      await updateSettings({ onboarded: true });
      router.replace('/(onboarding)/balances');
    } else await continueAfterSignIn();
  };
  const next = () => (page + 1 >= total ? void finish() : setPage(page + 1));

  const field = [type.body, styles.field, {
    color: t.colors.ink, backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.field,
    paddingHorizontal: t.spacing.md, minHeight: t.size.search,
  }];
  const digits = (max: number, set: (v: string) => void) => (v: string) => set(v.replace(/\D/g, '').slice(0, max));
  const choose = <T extends string>(options: readonly T[], labels: Record<T, string>, value: T | null, set: (v: T) => void) => (
    <PickerCard>
      {options.map((option) => (
        <PickerRow key={option} title={labels[option]} selected={value === option} onPress={() => set(option)} />
      ))}
    </PickerCard>
  );

  const pages = [
    { title: s.birthTitle, why: s.birthWhy, body: (
      <View style={{ gap: t.spacing.md }}>
        <SegmentedControl accessibilityLabel={s.birthTitle} value={calendar} onChange={switchCalendar}
          options={[{ value: 'bs', label: s.bs }, { value: 'ad', label: s.ad }]} />
        <View style={[styles.row, { gap: t.spacing.xs }]}>
          <TextInput value={day} onChangeText={digits(2, setDay)} placeholder={s.day} placeholderTextColor={t.colors.inkSubtle}
            keyboardType="number-pad" accessibilityLabel={s.day} style={field} />
          <TextInput value={month} onChangeText={digits(2, setMonth)} placeholder={s.month} placeholderTextColor={t.colors.inkSubtle}
            keyboardType="number-pad" accessibilityLabel={s.month} style={field} />
          <TextInput value={year} onChangeText={digits(4, setYear)} placeholder={s.year} placeholderTextColor={t.colors.inkSubtle}
            keyboardType="number-pad" accessibilityLabel={s.year} style={[field, styles.year]} />
        </View>
        {birth && !birth.ok ? <Text variant="bodyRead" color="danger" accessibilityLiveRegion="polite">{s.birthErrors[birth.reason]}</Text> : null}
      </View>
    ) },
    { title: s.stageTitle, why: s.stageWhy, body: (
      <View style={{ gap: t.spacing.md }}>
        {choose(STAGES, s.stages, stage, setStage)}
        {asksProfession(stage) ? (
          <View style={{ gap: t.spacing.sm }}>
            <Text variant="labelStrong">{s.professionTitle}</Text>
            <View style={[styles.wrap, { gap: t.spacing.xs }]}>
              {PROFESSIONS.map((p) => (
                <Chip key={p} label={s.professions[p]} state={profession === p ? 'selected' : 'default'}
                  onPress={() => setProfession(profession === p ? null : p)} />
              ))}
            </View>
            {profession === 'other' ? (
              <TextInput value={professionOther} onChangeText={(v) => setProfessionOther(v.slice(0, 40))} maxLength={40}
                placeholder={s.professionOther} placeholderTextColor={t.colors.inkSubtle} accessibilityLabel={s.professionOther}
                style={[field, styles.other]} />
            ) : null}
          </View>
        ) : null}
      </View>
    ) },
    { title: s.goalTitle, why: s.goalWhy, body: choose(GOALS, s.goals, goal, setGoal) },
    { title: s.moneyTitle, why: s.moneyWhy, body: (
      <PickerCard>
        {KINDS.map((kind) => (
          <PickerRow key={kind} title={s.kinds[kind]} selected={kinds.includes(kind)}
            onPress={() => setKinds(kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind])} />
        ))}
      </PickerCard>
    ) },
    ...(bands ? [{ title: s.incomeTitle, why: s.incomeWhy, body: (
      <PickerCard>
        {[...bands, { id: 'none' as const, label: s.incomeNone }].map((band) => (
          <PickerRow key={band.id} title={band.label} selected={income === band.id} onPress={() => setIncome(band.id)} />
        ))}
      </PickerCard>
    ) }] : []),
  ];
  const current = pages[page];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.colors.surface }} behavior="padding">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: t.spacing.xl,
        paddingTop: inset.top + t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
        {!editing && !existing ? <OnboardingProgress step={2} /> : null}
        <Text variant="eyebrow" color="inkSubtle">{s.step(page + 1, total)}</Text>
        <Text variant="titleScreen" accessibilityRole="header">{current.title}</Text>
        <Text variant="bodyRead" color="inkMuted">{current.why}</Text>
        {current.body}
        <View style={styles.flex} />
        <Button fullWidth size="lg" disabled={!valid || busy} label={page + 1 >= total ? s.done : s.next} onPress={next} />
        {bands && page === 4 ? <Button fullWidth variant="ghost" disabled={busy} label={s.skip} onPress={() => void finish('none')} /> : null}
        {page > 0 ? <Button fullWidth variant="ghost" label={s.back} onPress={() => setPage(page - 1)} /> : null}
        <View style={[styles.row, { gap: t.spacing.xs }]}>
          <Icon name="ShieldCheck" size={16} color="moneyIn" />
          <Text variant="meta" color="moneyIn" style={styles.flex}>{s.footer}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  field: { flex: 1, includeFontPadding: false, textAlign: 'center' },
  year: { flex: 1.4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  other: { flex: 0, textAlign: 'left' },
});
