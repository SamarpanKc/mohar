import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useReducedMotion, withSpring, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { skipsSms, type Goal, type MoneyKind } from '@/features/about/answers';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { PickerCard, PickerRow } from '@/features/quick-add/PickerList';
import { t as strings } from '@/i18n/en';
import { updateSettings, useSettings } from '@/lib/settings';
import { pushAboutYou, saveYourName } from '@/sync/profile';
import { Button, Icon, springs, Text, type, useTheme } from '@/ui';
import { motion } from '@/ui/theme';

const GOALS: Goal[] = ['track', 'save', 'split', 'shop'];
const KINDS: MoneyKind[] = ['bank', 'wallet', 'cash', 'card'];
const NAME_MAX = 40;

/** Each page slides in from the side it came from and fades up; the button row stays put. */
function enterFrom(direction: 1 | -1): EntryExitAnimationFunction {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateX: 32 * direction }] },
      animations: {
        opacity: withTiming(1, { duration: motion.base }),
        transform: [{ translateX: withSpring(0, springs.settle) }],
      },
    };
  };
}

/**
 * "About you": your name, what you want from Mohar, and where your money is,
 * one per page. `from=existing` is the one-time ask for people who set up
 * Mohar before these questions existed; it returns to the timeline.
 */
export default function AboutScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const from = useLocalSearchParams<{ from?: string }>().from;
  const existing = from === 'existing';
  // From Profile: the same pages, filled with your answers; saving goes back.
  const editing = from === 'edit';
  const settings = useSettings();
  const s = strings.about;
  const total = 3;

  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  // A name from Google is offered to keep; typing replaces it.
  const [name, setName] = useState(settings.name);
  const [goal, setGoal] = useState<Goal | null>(settings.goal || null);
  const [kinds, setKinds] = useState<MoneyKind[]>(editing || existing ? settings.moneyKinds : []);
  // Finishing routes on; a second tap must not start the SMS step twice.
  const [busy, setBusy] = useState(false);

  const valid = [name.trim().length > 0, goal !== null, kinds.length > 0][page];

  const finish = async () => {
    if (busy || !goal) return;
    setBusy(true);
    if (name.trim() !== settings.name) await saveYourName(name);
    await updateSettings({
      goal, moneyKinds: kinds, aboutAnsweredAt: new Date().toISOString(),
      // No longer asked: cleared so nothing old is kept or synced.
      birthDate: '', lifeStage: '', incomeBand: '', profession: '', professionOther: '',
    });
    void pushAboutYou();
    if (editing) router.back();
    else if (existing) router.replace('/(tabs)');
    else if (skipsSms(kinds)) {
      await updateSettings({ onboarded: true });
      router.replace('/(onboarding)/balances');
    } else await continueAfterSignIn();
  };
  const go = (to: number) => {
    setDirection(to > page ? 1 : -1);
    setPage(to);
  };
  const next = () => (page + 1 >= total ? void finish() : go(page + 1));

  const pages = [
    { title: s.nameTitle, why: s.nameWhy, body: (
      <TextInput value={name} onChangeText={(v) => setName(v.slice(0, NAME_MAX))} maxLength={NAME_MAX}
        placeholder={s.namePlaceholder} placeholderTextColor={t.colors.inkSubtle} accessibilityLabel={s.namePlaceholder}
        autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="next"
        onSubmitEditing={() => { if (valid) next(); }}
        style={[type.body, styles.field, {
          color: t.colors.ink, backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.field,
          paddingHorizontal: t.spacing.md, minHeight: t.size.search,
        }]} />
    ) },
    { title: s.goalTitle, why: s.goalWhy, body: (
      <PickerCard>
        {GOALS.map((option) => (
          <PickerRow key={option} title={s.goals[option]} meta={s.goalMeta[option]} selected={goal === option}
            onPress={() => setGoal(option)} />
        ))}
      </PickerCard>
    ) },
    { title: s.moneyTitle, why: s.moneyWhy, body: (
      <PickerCard>
        {KINDS.map((kind) => (
          <PickerRow key={kind} title={s.kinds[kind]} selected={kinds.includes(kind)}
            onPress={() => setKinds(kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind])} />
        ))}
      </PickerCard>
    ) },
  ];
  const current = pages[page];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.colors.surface }} behavior="padding">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: t.spacing.xl,
        paddingTop: inset.top + t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
        {!editing && !existing ? <OnboardingProgress step={2} /> : null}
        <Animated.View key={page} entering={reduceMotion ? undefined : enterFrom(direction)} style={{ gap: t.spacing.lg }}>
          <Text variant="eyebrow" color="inkSubtle">{s.step(page + 1, total)}</Text>
          <Text variant="titleScreen" accessibilityRole="header">{current.title}</Text>
          <Text variant="bodyRead" color="inkMuted">{current.why}</Text>
          {current.body}
        </Animated.View>
        <View style={styles.flex} />
        <Button fullWidth size="lg" disabled={!valid || busy} label={page + 1 >= total ? s.done : s.next} onPress={next} />
        {page > 0 ? <Button fullWidth variant="ghost" label={s.back} onPress={() => go(page - 1)} /> : null}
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
  field: { includeFontPadding: false },
});
