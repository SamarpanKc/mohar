import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { PasswordField } from '@/features/onboarding/PasswordField';
import { PASSWORD_MIN } from '@/features/onboarding/passwordTips';
import { t as strings } from '@/i18n/en';
import { holdHaptic } from '@/lib/haptics';
import { getSettings } from '@/lib/settings';
import { leavePasswordReset, setNewPassword } from '@/sync/auth';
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
  // Saved for an account other than the one this phone's data belongs to.
  const [savedElsewhere, setSavedElsewhere] = useState(false);
  const saved = useRef(false);
  // Leaving without saving: a reset for another account must not stay signed in here.
  useEffect(() => () => { if (!saved.current) void leavePasswordReset(); }, []);
  const save = async () => {
    if (busy) return;
    if (password.length < PASSWORD_MIN) { setNotice(copy.short); return; }
    setBusy(true); setNotice('');
    const result = await setNewPassword(password);
    setBusy(false);
    if (result === 'saved' || result === 'savedElsewhere') {
      saved.current = true; setPassword(''); holdHaptic();
      if (result === 'saved') void continueAfterSignIn();
      else setSavedElsewhere(true);
      return;
    }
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
        <Text variant="titleScreen" accessibilityRole="header">{savedElsewhere ? copy.savedTitle : copy.title}</Text>
        <Text variant="bodyRead" color="inkMuted" accessibilityLiveRegion="polite">{savedElsewhere ? copy.savedElsewhere : copy.text}</Text>
        {savedElsewhere ? (
          <Button fullWidth size="lg" label={copy.done}
            onPress={() => router.replace(getSettings().onboarded ? '/(tabs)' : '/(onboarding)/restore')} />
        ) : <>
          <PasswordField label={strings.auth.password} value={password} onChangeText={setPassword} kind="new"
            editable={!busy} onSubmit={() => void save()} />
          {notice ? <Text variant="bodyRead" accessibilityLiveRegion="polite">{notice}</Text> : null}
          {expired ? (
            <Button fullWidth size="lg" label={strings.auth.signin} onPress={() => router.replace('/(onboarding)/restore')} />
          ) : (
            <Button fullWidth size="lg" disabled={busy} label={busy ? strings.auth.working : copy.save} onPress={() => void save()} />
          )}
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
