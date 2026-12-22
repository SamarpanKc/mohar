import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { withoutAccount } from '@/features/onboarding/nextStep';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { PasswordField, fieldStyle } from '@/features/onboarding/PasswordField';
import { PASSWORD_MIN } from '@/features/onboarding/passwordTips';
import { RevealText } from '@/features/onboarding/RevealText';
import { rise } from '@/features/onboarding/rise';
import { TrustLine } from '@/features/onboarding/TrustLine';
import { t as strings } from '@/i18n/en';
import { getSettings } from '@/lib/settings';
import { connectGoogle } from '@/sync/google';
import { authenticate, resendConfirmation, sendPasswordReset, type AuthResult } from '@/sync/auth';
import { Button, Icon, Text, useTheme } from '@/ui';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What went wrong, or what to do next, like checking your email. */
type Notice = { text: string; tone: 'error' | 'info' };

/**
 * Sign in or create an account: first run's step 1, and from Profile later. Google
 * first, email one tap away, and always a way on without an account.
 */
export default function AccountScreen() {
  const t = useTheme();
  const animate = !useReducedMotion();
  // First run, as it was when the page opened: finishing must not change the page on its way out.
  const [firstRun] = useState(() => !getSettings().onboarded);
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.mode === 'signup' ? 'signup' : 'signin');
  const [byEmail, setByEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [problem, setProblem] = useState<AuthResult | null>(null);
  // Signed up, waiting for the confirm link: this email can ask for it again.
  const [confirmFor, setConfirmFor] = useState('');
  const copy = strings.auth;
  const fail = (text: string) => setNotice({ text, tone: 'error' });
  const info = (text: string) => setNotice({ text, tone: 'info' });
  // Typing again clears an error; a "check your email" note stays.
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    if (notice?.tone === 'error') { setNotice(null); setProblem(null); }
  };
  // Without an account: your name (once), then payment alerts, or back to the timeline.
  const proceed = () => {
    const step = withoutAccount(getSettings());
    router.replace(step === 'timeline' ? '/(tabs)' : step === 'name' ? '/(onboarding)/name' : '/(onboarding)/setup');
  };
  const google = async () => {
    setBusy(true); setNotice(null); setProblem(null);
    const result = await connectGoogle();
    setBusy(false);
    if (result === 'signedIn') void continueAfterSignIn(); else fail(copy[result]);
  };
  const submit = async () => {
    if (busy) return;
    setNotice(null); setProblem(null);
    if (!EMAIL.test(email.trim()) || password.length < (mode === 'signup' ? PASSWORD_MIN : 1)) {
      fail(copy.validation); return;
    }
    setBusy(true);
    const result = await authenticate(mode, email, password);
    setBusy(false);
    if (result === 'signedIn') { setPassword(''); void continueAfterSignIn(); return; }
    setProblem(result);
    if (result === 'confirmEmail') {
      info(copy.confirmEmail);
      setMode('signin'); setPassword(''); setConfirmFor(email.trim());
      return;
    }
    fail(copy[result]);
    // Not confirmed yet: offer the link again.
    if (result === 'notConfirmed') setConfirmFor(email.trim());
  };
  const forgot = async () => {
    if (busy) return;
    if (!EMAIL.test(email.trim())) { fail(copy.resetNeedsEmail); return; }
    setBusy(true); setNotice(null); setProblem(null);
    const result = await sendPasswordReset(email);
    setBusy(false);
    if (result === 'sent') info(copy.resetSent(email.trim())); else fail(copy[result]);
  };
  const resend = async () => {
    if (busy) return;
    setBusy(true); setNotice(null);
    const result = await resendConfirmation(confirmFor);
    setBusy(false);
    if (result === 'sent') info(copy.sentAgain(confirmFor)); else fail(copy[result]);
  };
  const switchMode = (next: 'signin' | 'signup') => { setMode(next); setNotice(null); setProblem(null); setConfirmFor(''); };
  const error = notice?.tone === 'error';
  const enter = (delay: number) => (animate ? rise(delay) : undefined);
  const signup = mode === 'signup';
  return (
    <OnboardingPage step={firstRun ? 1 : undefined} footer={(
      <View style={{ gap: t.spacing.xs }}>
        <Button fullWidth variant="ghostLight" disabled={busy} label={signup ? copy.haveAccount : copy.needAccount}
          onPress={() => switchMode(signup ? 'signin' : 'signup')} />
        <Button fullWidth variant="ghostLight" disabled={busy} label={copy.skip} onPress={proceed} />
      </View>
    )}>
      <RevealText key={mode} words={signup ? copy.signupTitle : copy.signinTitle} variant="titleScreen" delay={100} />
      <Animated.View entering={enter(350)} style={{ gap: t.spacing.md }}>
        <Text variant="bodyLg" color="mist">{signup ? copy.signupText : copy.signinText}</Text>
        <TrustLine icon="ShieldCheck" text={copy.privacy} />
      </Animated.View>
      <Animated.View entering={enter(500)} style={{ gap: t.spacing.md }}>
        <Button fullWidth size="lg" variant={byEmail ? 'glass' : 'light'} disabled={busy}
          label={busy && !byEmail ? copy.working : copy.google} onPress={() => void google()} />
        {byEmail ? null : <Button fullWidth size="lg" variant="glass" icon="Mail" disabled={busy} label={copy.useEmail} onPress={() => setByEmail(true)} />}
        {notice ? (
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm,
            padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: t.colors.mist }}>
            <Icon name={error ? 'TriangleAlert' : 'Mail'} size={20} color="deep" />
            <Text variant="bodyRead" color="tileInk" style={{ flex: 1 }}>{notice.text}</Text>
          </View>
        ) : null}
      </Animated.View>
      {byEmail ? (
        <Animated.View entering={enter(0)} style={{ gap: t.spacing.md }}>
          <View style={{ gap: t.spacing.xs }}>
            <Text variant="label" color="mist">{copy.email}</Text>
            <TextInput accessibilityLabel={copy.email} value={email} onChangeText={edit(setEmail)} editable={!busy}
              autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email"
              selectionColor={t.colors.spark} style={fieldStyle(t, true)} />
          </View>
          <PasswordField onDark label={copy.password} value={password} onChangeText={edit(setPassword)} editable={!busy}
            kind={signup ? 'new' : 'current'} onSubmit={() => void submit()} />
          {problem === 'exists' && signup ? (
            <Button fullWidth variant="glass" disabled={busy} label={copy.signInInstead} onPress={() => switchMode('signin')} />
          ) : null}
          {confirmFor && !signup ? (
            <Button fullWidth variant="glass" disabled={busy} label={copy.sendAgain} onPress={() => void resend()} />
          ) : null}
          <Button fullWidth size="lg" variant="light" disabled={busy} label={busy ? copy.working : signup ? copy.signup : copy.signin}
            onPress={() => void submit()} />
          {signup ? null : <Button fullWidth variant="ghostLight" disabled={busy} label={copy.forgot} onPress={() => void forgot()} />}
        </Animated.View>
      ) : null}
    </OnboardingPage>
  );
}
