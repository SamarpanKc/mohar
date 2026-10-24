import { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkInbox, shareText, type CheckResult } from '@/features/capture/check';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { Button, Text, useTheme } from '@/ui';

/** Which bank and wallet SMS Mohar could read, with unread formats redacted. */
export default function CaptureCheckScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const c = strings.captureCheck;

  const scan = async () => {
    setBusy(true); setFailed(false);
    try { setResult(await checkInbox()); } catch { setFailed(true); } finally { setBusy(false); }
  };
  const formats = result ? shareText(result) : '';

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.surface }}>
      <TopBar variant="detail" title={c.title} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.md, paddingBottom: inset.bottom + t.spacing.xl, gap: t.spacing.md }}>
        <Text variant="bodyRead" color="inkMuted">{c.text}</Text>
        <Button fullWidth size="lg" variant={result ? 'secondary' : 'primary'} disabled={busy}
          label={busy ? c.scanning : c.scan} onPress={() => void scan()} />
        {failed ? <Text variant="bodyRead" color="danger" accessibilityLiveRegion="polite">{c.failed}</Text> : null}
        {result ? (
          <Text variant="meta" color="inkMuted">
            {[c.read(result.read), c.payments(result.payments), c.notUnderstood(result.notUnderstood)].join(' · ')}
          </Text>
        ) : null}
        {result && result.notUnderstood === 0 ? <Text variant="bodyRead">{c.empty}</Text> : null}
        {result?.senders.map((entry) => (
          <View key={entry.sender} style={{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.lg, padding: t.spacing.md, gap: t.spacing.xs }}>
            <Text variant="titleSection">{entry.sender}</Text>
            <Text variant="meta" color="inkMuted">
              {[c.read(entry.read), c.payments(entry.payments), c.notUnderstood(entry.formats.length)].join(' · ')}
            </Text>
            {entry.formats.map((format) => (
              <Text key={format} variant="meta" selectable>{format}</Text>
            ))}
          </View>
        ))}
        {formats ? (
          <>
            <Text variant="meta" color="inkMuted">{c.shareNote}</Text>
            <Button fullWidth variant="secondary" icon="ArrowUpRight" label={c.share}
              onPress={() => void Share.share({ message: formats }).catch(() => undefined)} />
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
