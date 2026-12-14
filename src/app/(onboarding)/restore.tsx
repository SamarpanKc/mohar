import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { withoutAccount } from '@/features/onboarding/nextStep';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { PasswordField, fieldStyle } from '@/features/onboarding/PasswordField';
import { t as strings } from '@/i18n/en';
import { getSettings } from '@/lib/settings';
import { connectGoogle } from '@/sync/google';
import { authenticate, resendConfirmation, sendPasswordReset, type AuthResult } from '@/sync/auth';
import { Button, Icon, Text, useTheme } from '@/ui';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What went wrong (red), or what to do next, like checking your email (blue). */
type Notice = { text: string; tone: 'error' | 'info' };

export default function AccountScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.mode === 'signup' ? 'signup' : 'signin');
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
  // Without an account: About you first (once), then capture setup or the timeline.
  const proceed = () => {
    const step = withoutAccount(getSettings());
    if (step === 'about') router.replace('/(onboarding)/about');
    else if (step === 'aboutExisting') router.replace({ pathname: '/(onboarding)/about', params: { from: 'existing' } });
    else router.replace(step === 'timeline' ? '/(tabs)' : '/(onboarding)/setup');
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
    if (!EMAIL.test(email.trim()) || password.length < (mode === 'signup' ? 8 : 1)) {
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
  return (
    // Padding on both platforms: an edge-to-edge Android window doesn't resize for the keyboard.
    // The status bar inset sits outside the scroll, so content never slides under the clock.
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.colors.surface, paddingTop: inset.top }}>
    <ScrollView keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: t.colors.surface }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl,
        paddingTop: t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      {!getSettings().onboarded ? <OnboardingProgress step={1} /> : null}
      <Icon name="Activity" color="brandText" />
      <Text variant="titleScreen">{mode === 'signup' ? copy.signup : copy.signin}</Text>
      <Text variant="bodyRead" color="inkMuted">{copy.description}</Text>
      <Button fullWidth variant="secondary" disabled={busy} label={copy.google} onPress={() => void google()} />
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="label">{copy.email}</Text>
        <TextInput accessibilityLabel={copy.email} value={email} onChangeText={edit(setEmail)} editable={!busy}
          autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={fieldStyle(t)} />
      </View>
      <PasswordField label={copy.password} value={password} onChangeText={edit(setPassword)} editable={!busy}
        kind={mode === 'signup' ? 'new' : 'current'} onSubmit={() => void submit()} />
      {mode === 'signin' ? <Button variant="ghost" disabled={busy} label={copy.forgot} onPress={() => void forgot()} /> : null}
      {notice ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm,
          padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: error ? t.colors.dangerSoft : t.colors.brandSoft }}>
          <Icon name={error ? 'TriangleAlert' : 'Mail'} size={20} color={error ? 'danger' : 'brandText'} />
          <Text variant="bodyRead" color={error ? 'danger' : 'ink'} style={{ flex: 1 }}>{notice.text}</Text>
        </View>
      ) : null}
      {problem === 'exists' && mode === 'signup' ? (
        <Button fullWidth variant="secondary" disabled={busy} label={copy.signInInstead} onPress={() => switchMode('signin')} />
      ) : null}
      {confirmFor && mode === 'signin' ? (
        <Button fullWidth variant="secondary" disabled={busy} label={copy.sendAgain} onPress={() => void resend()} />
      ) : null}
      <Button fullWidth size="lg" disabled={busy} label={busy ? copy.working : mode === 'signup' ? copy.signup : copy.signin}
        onPress={() => void submit()} />
      <Button fullWidth variant="secondary" disabled={busy}
        label={mode === 'signup' ? copy.haveAccount : copy.needAccount}
        onPress={() => switchMode(mode === 'signup' ? 'signin' : 'signup')} />
      <Button fullWidth variant="ghost" disabled={busy} label={copy.skip} onPress={proceed} />
      <Text variant="meta" color="inkMuted">{copy.privacy}</Text>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

