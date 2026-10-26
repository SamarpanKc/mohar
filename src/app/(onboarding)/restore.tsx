import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { withoutAccount } from '@/features/onboarding/nextStep';
import { OnboardingProgress } from '@/features/onboarding/OnboardingProgress';
import { t as strings } from '@/i18n/en';
import { getSettings } from '@/lib/settings';
import { connectGoogle } from '@/sync/google';
import { authenticate } from '@/sync/auth';
import { Button, Icon, Text, useTheme } from '@/ui';

export default function AccountScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.mode === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || password.length < (mode === 'signup' ? 8 : 1)) {
      setNotice(copy.validation); return;
    }
    setBusy(true);
    const result = await authenticate(mode, email, password);
    setBusy(false);
    if (result === 'signedIn') { setPassword(''); void continueAfterSignIn(); return; }
    setNotice(copy[result]);
    if (result === 'confirmEmail') { setMode('signin'); setPassword(''); }
  };
  const field = { ...t.type.body, color: t.colors.ink, backgroundColor: t.colors.surfaceRaised,
    borderColor: t.colors.line, borderWidth: t.size.hairline, borderRadius: t.radius.field,
    padding: t.spacing.md, minHeight: t.size.button.lg };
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
          autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={field} />
      </View>
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="label">{copy.password}</Text>
        <TextInput accessibilityLabel={copy.password} value={password} onChangeText={setPassword} editable={!busy}
          autoCapitalize="none" autoCorrect={false} secureTextEntry={!showPassword}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          onSubmitEditing={() => void submit()} style={field} />
        <Button label={showPassword ? copy.hidePassword : copy.showPassword} variant="ghost"
          onPress={() => setShowPassword(!showPassword)} />
      </View>
      {notice ? <Text variant="bodyRead" accessibilityLiveRegion="polite">{notice}</Text> : null}
      <Button fullWidth size="lg" disabled={busy} label={busy ? copy.working : mode === 'signup' ? copy.signup : copy.signin}
        onPress={() => void submit()} />
      <Button fullWidth variant="secondary" disabled={busy}
        label={mode === 'signup' ? copy.haveAccount : copy.needAccount}
        onPress={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setNotice(''); }} />
      <Button fullWidth variant="ghost" disabled={busy} label={copy.skip} onPress={proceed} />
      <Text variant="meta" color="inkMuted">{copy.privacy}</Text>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

