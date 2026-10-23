import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { continueAfterSignIn } from '@/features/onboarding/afterSignIn';
import { finishGoogle, googleWantsMail } from '@/sync/google';
import { t as strings } from '@/i18n/en';
import { Button, Text, useTheme } from '@/ui';

export default function AuthCallback() {
  const t = useTheme();
  const params = useLocalSearchParams<{ code?: string; sb_flow_id?: string; error?: string }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams();
    if (typeof params.code === 'string') query.set('code', params.code);
    if (typeof params.sb_flow_id === 'string') query.set('sb_flow_id', params.sb_flow_id);
    if (params.error) query.set('error', 'denied');
    const mail = googleWantsMail();
    void finishGoogle('trackflow://auth/callback?' + query).then(result => {
      if (result !== 'signedIn') setFailed(true);
      else if (mail) router.replace('/mail');
      else void continueAfterSignIn();
    });
  }, [params.code, params.sb_flow_id, params.error]);
  return <View style={{ flex: 1, justifyContent: 'center', padding: t.spacing.xl, gap: t.spacing.md, backgroundColor: t.colors.surface }}>
    <Text variant="bodyRead">{failed ? strings.auth.failed : strings.auth.working}</Text>
    {failed ? <Button label={strings.auth.signin} onPress={() => router.replace('/(onboarding)/restore')} /> : null}
  </View>;
}

