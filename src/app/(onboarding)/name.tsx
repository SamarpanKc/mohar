import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';

import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { fieldStyle } from '@/features/onboarding/PasswordField';
import { RevealText } from '@/features/onboarding/RevealText';
import { rise } from '@/features/onboarding/rise';
import { SampleAlert } from '@/features/onboarding/SampleAlert';
import { SAMPLE_MINOR } from '@/features/onboarding/SampleCapture';
import { clockLabel, reminderLine } from '@/features/reminder/reminderText';
import { t as strings } from '@/i18n/en';
import { callIdeas, callNameOf } from '@/lib/callName';
import { holdHaptic, tickHaptic } from '@/lib/haptics';
import { deviceLocale, inNepal } from '@/lib/locale';
import { formatMoney } from '@/lib/money';
import { getSettings, updateSettings } from '@/lib/settings';
import { pushAboutYou, saveYourName } from '@/sync/profile';
import { Button, PressableScale, springs, Text, useTheme } from '@/ui';
import { motion, withAlpha } from '@/ui/theme';

const s = strings.onboarding.name;
const NAME_MAX = 40;
/** "Good to meet you" stays up long enough to read. */
const GREETING_MS = 1700;
const SAMPLE_DAY = { spentToday: SAMPLE_MINOR, usualDay: 0, needsLook: 0, duplicates: 0, paymentsToday: 1 };

/**
 * First run, step 2: what Mohar calls you. Type your name, pick how you like to be
 * addressed, and tonight's reminder below says it back as you type. A display name
 * only, kept apart from your full name (src/lib/callName.ts).
 */
export default function NameScreen() {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const [settings] = useState(getSettings);
  // A name from Google is offered to keep; typing replaces it.
  const [typed, setTyped] = useState(settings.name);
  // Which idea is picked, by place: "with ji" stays picked while you keep typing.
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [greeting, setGreeting] = useState('');

  const ideas = callIdeas(typed, inNepal(deviceLocale()), s.playful);
  // Nothing typed: nobody is called anything until they tap an idea.
  const [playful, setPlayful] = useState(false);
  const index = Math.min(pick, ideas.length - 1);
  const call = typed.trim() || playful ? ideas[index] : '';
  const preview = reminderLine(SAMPLE_DAY, 1, (minor) => formatMoney(minor), call);

  // The reminder gives a small hop each time it learns what to call you.
  const hop = useSharedValue(1);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (!reduceMotion) hop.value = withSequence(withTiming(1.025, { duration: motion.press }), withSpring(1, springs.fluid));
  }, [call, hop, reduceMotion]);
  const hopping = useAnimatedStyle(() => ({ transform: [{ scale: hop.value }] }));

  useEffect(() => {
    if (!greeting) return;
    const id = setTimeout(() => void continueAfterSignIn().catch(() => { setGreeting(''); setBusy(false); setError(true); }), GREETING_MS);
    return () => clearTimeout(id);
  }, [greeting]);

  const save = async (keep: boolean) => {
    if (busy) return;
    setBusy(true); setError(false);
    Keyboard.dismiss();
    try {
      if (keep && typed.trim() !== settings.name) await saveYourName(typed);
      await updateSettings({ callName: keep ? call : '', aboutAnsweredAt: new Date().toISOString() });
      void pushAboutYou();
      if (keep) { holdHaptic(); setGreeting(callNameOf(getSettings())); }
      else await continueAfterSignIn();
    } catch {
      setBusy(false); setError(true);
    }
  };
  const choose = (i: number) => { tickHaptic(); setPick(i); setPlayful(true); };

  if (greeting) {
    const name = greeting.split(' ');
    return (
      <OnboardingPage step={2}>
        <View style={styles.center} accessibilityLiveRegion="polite">
          <RevealText variant={greeting.length > 10 ? 'titleScreen' : 'display'} delay={100}
            words={[...s.greeting, ...name.map((word, i) => ({ text: i === name.length - 1 ? `${word}.` : word, key: i === 0 }))]} />
        </View>
      </OnboardingPage>
    );
  }

  const enter = (delay: number) => (reduceMotion ? undefined : rise(delay));
  return (
    <OnboardingPage step={2} footer={(
      <View style={{ gap: t.spacing.sm }}>
        {error ? <Text variant="bodyRead" color="hueCoral" accessibilityLiveRegion="polite">{strings.onboarding.failed}</Text> : null}
        <Button variant="light" size="lg" fullWidth icon="ArrowRight" iconEnd disabled={!call || busy}
          label={call ? s.cta(call) : s.ctaEmpty} onPress={() => void save(true)} />
        <Button variant="ghostLight" fullWidth disabled={busy} label={s.skip} onPress={() => void save(false)} />
      </View>
    )}>
      <RevealText words={s.title} variant="titleScreen" delay={120} />
      <Animated.View entering={enter(450)} style={{ gap: t.spacing.md }}>
        <TextInput value={typed} onChangeText={setTyped} maxLength={NAME_MAX} placeholder={s.placeholder}
          placeholderTextColor={withAlpha(t.colors.mist, 0.65)} selectionColor={t.colors.spark} accessibilityLabel={s.placeholder}
          autoCapitalize="words" autoComplete="name" textContentType="name" autoCorrect={false} returnKeyType="done"
          style={[fieldStyle(t, true), t.type.titleSheet]} />
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="label" color="mist">{s.pick}</Text>
          <View accessibilityRole="radiogroup" style={[styles.ideas, { gap: t.spacing.xs }]}>
            {ideas.map((idea, i) => {
              const on = call !== '' && i === index;
              return (
                <PressableScale key={i} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={idea}
                  onPress={() => choose(i)}
                  style={[styles.idea, { minHeight: t.size.touch, paddingHorizontal: t.spacing.md, borderRadius: t.radius.full,
                    backgroundColor: on ? t.colors.spark : t.colors.scrimLight }]}>
                  <Text variant="label" color={on ? 'tileInk' : 'mist'} numberOfLines={1}>{idea}</Text>
                </PressableScale>
              );
            })}
          </View>
        </View>
      </Animated.View>
      <Animated.View entering={enter(650)} style={{ gap: t.spacing.xs }}>
        <Text variant="label" color="mist">{s.preview}</Text>
        <Animated.View style={hopping}>
          <SampleAlert when={clockLabel(settings.reminderTime)} title={preview.title} text={preview.text} />
        </Animated.View>
        <Text variant="meta" color="mist">{s.why}</Text>
      </Animated.View>
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, justifyContent: 'center' },
  ideas: { flexDirection: 'row', flexWrap: 'wrap' },
  idea: { justifyContent: 'center', maxWidth: '100%' },
});
