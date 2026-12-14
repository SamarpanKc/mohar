import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { PasswordField } from '@/features/onboarding/PasswordField';
import { t as strings } from '@/i18n/en';
import { setNewPassword } from '@/sync/auth';
import { Button, Icon, Text, useTheme } from '@/ui';

/** Opened by a password reset link, already signed in: pick the new password, then carry on. */
export default function NewPasswordScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const copy = strings.newPassword;
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [expired, setExpired] = useState(false);
  const save = async () => {
    if (busy) return;
    if (password.length < 8) { setNotice(copy.short); return; }
    setBusy(true); setNotice('');
    const result = await setNewPassword(password);
    setBusy(false);
    if (result === 'saved') { setPassword(''); void continueAfterSignIn(); return; }
    setExpired(result === 'expired');
    setNotice(result === 'weak' || result === 'same' || result === 'expired' ? copy[result] : strings.auth[result]);
  };
  return (
    // Padding on both platforms: an edge-to-edge Android window doesn't resize for the keyboard.
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.colors.surface, paddingTop: inset.top }}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing.xl,
          paddingTop: t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
        <Icon name="Lock" color="brandText" />
        <Text variant="titleScreen">{copy.title}</Text>
        <Text variant="bodyRead" color="inkMuted">{copy.text}</Text>
        <PasswordField label={strings.auth.password} value={password} onChangeText={setPassword} kind="new"
          editable={!busy} onSubmit={() => void save()} />
        {notice ? <Text variant="bodyRead" accessibilityLiveRegion="polite">{notice}</Text> : null}
        {expired ? (
          <Button fullWidth size="lg" label={strings.auth.signin} onPress={() => router.replace('/(onboarding)/restore')} />
        ) : (
          <Button fullWidth size="lg" disabled={busy} label={busy ? strings.auth.working : copy.save} onPress={() => void save()} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
