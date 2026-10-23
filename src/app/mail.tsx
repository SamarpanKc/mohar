import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBar } from '@/features/timeline/TopBar';
import { connectGoogle, clearGmailAccess } from '@/sync/google';
import { GmailError, importGmail, type MailProgress } from '@/sync/gmail';
import { t as strings } from '@/i18n/en';
import { Button, Chip, Text, useTheme } from '@/ui';

const BANKS = ['NABIL', 'NICASIA', 'NIMB', 'GLOBALIME', 'NMB', 'SIDDHARTHA'];
export default function MailScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const [sender, setSender] = useState('');
  const [bank, setBank] = useState(BANKS[0]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState<MailProgress | null>(null);
  const connect = async () => {
    setBusy(true); setMessage('');
    const result = await connectGoogle(true);
    setBusy(false);
    setMessage(result === 'signedIn' ? strings.mail.connected : result === 'wrongAccount' ? strings.cloud.wrongAccount : strings.mail.connectFailed);
  };
  const scan = async () => {
    setBusy(true); setMessage(''); setProgress(null);
    try { const result = await importGmail(sender, bank, setProgress); setProgress(result); setMessage(strings.mail.done); }
    catch (error) { setMessage(error instanceof GmailError && error.reason === 'sender' ? strings.mail.invalidSender :
      error instanceof GmailError && error.reason === 'connect' ? strings.mail.reconnect : strings.mail.failed); }
    finally { setBusy(false); }
  };
  // Padding on both platforms: an edge-to-edge Android window doesn't resize for the keyboard.
  return <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.colors.surface }}>
    <TopBar variant="detail" title={strings.mail.title} />
    <ScrollView keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: t.spacing.xl, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.lg }}>
      <Text variant="bodyRead" color="inkMuted">{strings.mail.consent}</Text>
      <Button fullWidth variant="secondary" disabled={busy} label={strings.mail.connect} onPress={() => void connect()} />
      <Text variant="label">{strings.mail.sender}</Text>
      <TextInput value={sender} onChangeText={setSender} editable={!busy} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" accessibilityLabel={strings.mail.sender}
        style={{ ...t.type.body, color: t.colors.ink, backgroundColor: t.colors.surfaceRaised,
          borderRadius: t.radius.field, padding: t.spacing.md, minHeight: t.size.button.lg }} />
      <Text variant="meta" color="inkMuted">{strings.mail.senderHelp}</Text>
      <Text variant="label">{strings.mail.bank}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
        {BANKS.map(value => <Button key={value} label={value} variant={bank === value ? 'secondary' : 'ghost'}
          disabled={busy} onPress={() => setBank(value)} />)}
      </View>
      <Button fullWidth size="lg" disabled={busy || !sender.trim()} label={busy ? strings.auth.working : strings.mail.import}
        onPress={() => void scan()} />
      {progress ? <Text variant="bodyRead" accessibilityLiveRegion="polite">{strings.mail.progress(progress.imported, progress.scanned, progress.skipped, progress.duplicates)}</Text> : null}
      {message ? <Text variant="bodyRead" accessibilityLiveRegion="polite">{message}</Text> : null}
      <Text variant="meta" color="inkMuted">{strings.mail.limitations}</Text>
      <Button fullWidth variant="ghost" disabled={busy} label={strings.mail.disconnect}
        onPress={() => { clearGmailAccess(); setMessage(strings.mail.disconnected); }} />
    </ScrollView>
  </KeyboardAvoidingView>;
}

