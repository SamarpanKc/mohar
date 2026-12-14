import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { rescanAll } from '@/features/onboarding/scan';
import { applyReminderSchedule } from '@/features/reminder/reminder';
import { clockLabel } from '@/features/reminder/reminderText';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import {
  captureSupported, checkAlerts, checkNotifications, checkSms, deviceMaker, openAlertSettings, openAppSettings, openBatterySettings,
  requestNotifications, requestSms, type Access,
} from '@/lib/captureAccess';
import { REMINDER_TIMES, updateSettings, useSettings, type ReminderTime } from '@/lib/settings';
import { Button, ListGroup, ListRow, SegmentedControl, Switch, Text, useTheme } from '@/ui';

/**
 * Settings → SMS and alerts: what Mohar may read (payment alerts, bank SMS history)
 * and tell you, each fixable in one tap, the evening reminder, and the 90-day import.
 * Unlike the first-run capture step, nothing here ends setup.
 */
export default function CaptureSettingsScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const c = strings.captureSettings;
  const [reading, setReading] = useState<Access | null>(null);
  const [sms, setSms] = useState<Access | null>(null);
  const [alerts, setAlerts] = useState<Access | null>(null);
  const [scan, setScan] = useState<'idle' | 'running' | 'failed' | number>('idle');
  const settings = useSettings();
  // The alarm follows Settings as soon as they are saved.
  const setReminder = (patch: { reminderOn?: boolean; reminderTime?: ReminderTime }) =>
    void updateSettings(patch).then(applyReminderSchedule);

  useEffect(() => {
    const refresh = () => {
      checkAlerts().then(setReading, () => setReading(null));
      checkSms().then(setSms, () => setSms(null));
      checkNotifications().then(setAlerts, () => setAlerts(null));
    };
    refresh();
    // Back from Android settings: show what changed there.
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, []);

  const label = (access: Access | null) =>
    access === 'granted' ? c.allowed : access === 'blocked' ? c.blocked : access === 'unsupported' ? c.unavailable : c.off;
  const fix = async (kind: 'sms' | 'alerts', access: Access | null) => {
    if (access === 'granted' || access === 'unsupported') return;
    if (access === 'blocked') { await openAppSettings(); return; }
    if (kind === 'sms') setSms(await requestSms()); else setAlerts(await requestNotifications());
  };
  // The import asks for SMS access first when it isn't allowed yet.
  const rescan = async () => {
    if (sms !== 'granted') {
      const access = await requestSms();
      setSms(access);
      if (access === 'blocked') await openAppSettings();
      if (access !== 'granted') return;
    }
    setScan('running');
    try {
      const result = await rescanAll();
      setScan(result ? result.added.length : 'failed');
    } catch {
      setScan('failed');
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" title={c.title} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.spacing.md, paddingBottom: inset.bottom + t.spacing.xxl, gap: t.spacing.md }}>
        <ListGroup>
          {reading !== 'unsupported' ? (
            <ListRow icon="Bell" title={c.reading} meta={c.readingMeta} value={label(reading)} chevron={false}
              onPress={reading === 'granted' ? undefined : () => void openAlertSettings()} />
          ) : null}
          <ListRow icon="MessageSquareText" title={c.sms} meta={c.smsMeta} value={label(sms)} chevron={false}
            onPress={sms === 'granted' ? undefined : () => void fix('sms', sms)} />
          <ListRow icon="Send" title={c.alerts} value={label(alerts)} chevron={false}
            onPress={alerts === 'granted' ? undefined : () => void fix('alerts', alerts)} />
          {captureSupported ? (
            <ListRow icon="Activity"
              title={strings.onboarding.setup.batteryTitle(deviceMaker() ?? strings.onboarding.setup.batteryMakerFallback)}
              meta={strings.onboarding.setup.batteryText} onPress={() => void openBatterySettings()} />
          ) : null}
        </ListGroup>

        {captureSupported ? (
          <ListGroup>
            <ListRow icon="Moon" title={c.reminder} meta={c.reminderMeta}
              trailing={<Switch value={settings.reminderOn} accessibilityLabel={c.reminder}
                onValueChange={(on) => setReminder({ reminderOn: on })} />} />
            {settings.reminderOn ? (
              <View style={{ padding: t.spacing.md }}>
                <SegmentedControl<ReminderTime> accessibilityLabel={c.reminderTime} value={settings.reminderTime}
                  options={REMINDER_TIMES.map((time) => ({ value: time, label: clockLabel(time) }))}
                  onChange={(time) => setReminder({ reminderTime: time })} />
              </View>
            ) : null}
          </ListGroup>
        ) : null}

        {captureSupported ? (
          <View style={{ gap: t.spacing.xs }}>
            <Button fullWidth variant="secondary" icon="MessageSquareText" disabled={scan === 'running'}
              label={scan === 'running' ? c.rescanning : settings.smsImportedAt ? c.rescan : c.importHistory}
              onPress={() => void rescan()} />
            <Text variant="meta" color={scan === 'failed' ? 'danger' : 'inkMuted'} accessibilityLiveRegion="polite">
              {scan === 'failed' ? c.rescanFailed : typeof scan === 'number' ? c.found(scan) : c.rescanNote}
            </Text>
          </View>
        ) : null}

        <Text variant="meta" color="inkMuted">{strings.captureImport.privacy}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
