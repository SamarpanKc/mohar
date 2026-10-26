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
import { authenticate, resendConfirmation, sendPasswordReset } from '@/sync/auth';
import { Button, Icon, Text, useTheme } from '@/ui';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AccountScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.mode === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  // Signed up, waiting for the confirm link: this email can ask for it again.
  const [confirmFor, setConfirmFor] = useState('');
  const copy = strings.auth;
  // Without an account: About you first (once), then capture setup or the timeline.
  const proceed = () => {
    const step = withoutAccount(getSettings());
    if (step === 'about') router.replace('/(onboarding)/about');
    else if (step === 'aboutExisting') router.replace({ pathname: '/(onboarding)/about', params: { from: 'existing' } });
    else router.replace(step === 'timeline' ? '/(tabs)' : '/(onboarding)/setup');
  };
  const google = async () => {
    setBusy(true); setNotice('');
    const result = await connectGoogle();
    setBusy(false);
    if (result === 'signedIn') void continueAfterSignIn(); else setNotice(copy[result]);
  };
  const submit = async () => {
    if (busy) return;
    setNotice('');
    if (!EMAIL.test(email.trim()) || password.length < (mode === 'signup' ? 8 : 1)) {
      setNotice(copy.validation); return;
    }
    setBusy(true);
    const result = await authenticate(mode, email, password);
    setBusy(false);
    if (result === 'signedIn') { setPassword(''); void continueAfterSignIn(); return; }
    setNotice(copy[result]);
    if (result === 'confirmEmail') { setMode('signin'); setPassword(''); setConfirmFor(email.trim()); }
  };
  const forgot = async () => {
    if (busy) return;
    if (!EMAIL.test(email.trim())) { setNotice(copy.resetNeedsEmail); return; }
    setBusy(true); setNotice('');
    const result = await sendPasswordReset(email);
    setBusy(false);
    setNotice(result === 'sent' ? copy.resetSent(email.trim()) : copy[result]);
  };
  const resend = async () => {
    if (busy) return;
    setBusy(true); setNotice('');
    const result = await resendConfirmation(confirmFor);
    setBusy(false);
    setNotice(result === 'sent' ? copy.sentAgain(confirmFor) : copy[result]);
  };
  return (
    // Padding on both platforms: an edge-to-edge Android window doesn't resize for the keyboard.
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.colors.surface }}>
    <ScrollView keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: t.colors.surface }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl,
        paddingTop: inset.top + t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      {!getSettings().onboarded ? <OnboardingProgress step={1} /> : null}
      <Icon name="Activity" color="brandText" />
      <Text variant="titleScreen">{mode === 'signup' ? copy.signup : copy.signin}</Text>
      <Text variant="bodyRead" color="inkMuted">{copy.description}</Text>
      <Button fullWidth variant="secondary" disabled={busy} label={copy.google} onPress={() => void google()} />
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="label">{copy.email}</Text>
        <TextInput accessibilityLabel={copy.email} value={email} onChangeText={setEmail} editable={!busy}
          autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={fieldStyle(t)} />
      </View>
      <PasswordField label={copy.password} value={password} onChangeText={setPassword} editable={!busy}
        kind={mode === 'signup' ? 'new' : 'current'} onSubmit={() => void submit()} />
      {mode === 'signin' ? <Button variant="ghost" disabled={busy} label={copy.forgot} onPress={() => void forgot()} /> : null}
      {notice ? <Text variant="bodyRead" accessibilityLiveRegion="polite">{notice}</Text> : null}
      {confirmFor && mode === 'signin' ? (
        <Button fullWidth variant="secondary" disabled={busy} label={copy.sendAgain} onPress={() => void resend()} />
      ) : null}
      <Button fullWidth size="lg" disabled={busy} label={busy ? copy.working : mode === 'signup' ? copy.signup : copy.signin}
        onPress={() => void submit()} />
      <Button fullWidth variant="secondary" disabled={busy}
        label={mode === 'signup' ? copy.haveAccount : copy.needAccount}
        onPress={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setNotice(''); setConfirmFor(''); }} />
      <Button fullWidth variant="ghost" disabled={busy} label={copy.skip} onPress={proceed} />
      <Text variant="meta" color="inkMuted">{copy.privacy}</Text>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

