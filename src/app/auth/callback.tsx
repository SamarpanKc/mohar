import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { finishAuthLink } from '@/sync/google';
import { t as strings } from '@/i18n/en';
import { Button, Text, useTheme } from '@/ui';

/** Google sign-in, confirm-email and password reset links all land here. */
export default function AuthCallback() {
  const t = useTheme();
  const params = useLocalSearchParams<{ code?: string; sb_flow_id?: string; error?: string }>();
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams();
    if (typeof params.code === 'string') query.set('code', params.code);
    if (typeof params.sb_flow_id === 'string') query.set('sb_flow_id', params.sb_flow_id);
    if (params.error) query.set('error', 'denied');
    void finishAuthLink('mohar://auth/callback?' + query).then(result => {
      if (result === 'recovery') router.replace('/auth/new-password');
      else if (result === 'signedIn') void continueAfterSignIn();
      else setFailed(result === 'wrongAccount' ? strings.auth.wrongAccount : strings.auth.linkFailed);
    });
  }, [params.code, params.sb_flow_id, params.error]);
  return <View style={{ flex: 1, justifyContent: 'center', padding: t.spacing.xl, gap: t.spacing.md, backgroundColor: t.colors.surface }}>
    <Text variant="bodyRead">{failed ?? strings.auth.working}</Text>
    {failed ? <Button label={strings.auth.signin} onPress={() => router.replace('/(onboarding)/restore')} /> : null}
  </View>;
}

