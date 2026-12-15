const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');

const FILES = ['MoharSmsModule.kt', 'MoharSmsPackage.kt', 'MoharSmsReceiver.kt', 'MoharSmsTaskService.kt', 'MoharReminder.kt', 'MoharAlerts.kt'];

/** Replaces any earlier copy of the same component, so prebuild stays idempotent. */
function upsert(list, entry) {
  return (list ?? []).filter((item) => item.$['android:name'] !== entry.$['android:name']).concat(entry);
}

module.exports = function withSmsReader(config) {
  config = withMainApplication(config, (mod) => {
    const marker = 'PackageList(this).packages.apply {';
    if (!mod.modResults.contents.includes('add(MoharSmsPackage())')) {
      if (!mod.modResults.contents.includes(marker)) throw new Error('Mohar: unsupported MainApplication template');
      mod.modResults.contents = mod.modResults.contents.replace(marker, marker + '\n          add(MoharSmsPackage())');
    }
    return mod;
  });
  // New-SMS receiver (only the system can send it: BROADCAST_SMS) and the JS task it starts.
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.receiver = upsert(app.receiver, {
      $: { 'android:name': '.MoharSmsReceiver', 'android:exported': 'true', 'android:permission': 'android.permission.BROADCAST_SMS' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.provider.Telephony.SMS_RECEIVED' } }] }],
    });
    app.service = upsert(app.service, { $: { 'android:name': '.MoharSmsTaskService', 'android:exported': 'false' } });
    // Payment alerts: only Android can bind the listener (you turn it on in notification access).
    app.service = upsert(app.service, {
      $: {
        'android:name': '.MoharAlertListener', 'android:label': 'Mohar payment alerts', 'android:exported': 'true',
        'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }] }],
    });
    app.service = upsert(app.service, { $: { 'android:name': '.MoharAlertTaskService', 'android:exported': 'false' } });
    // Evening reminder alarm, set again after a restart, an app update, or a time zone or clock change.
    app.receiver = upsert(app.receiver, {
      $: { 'android:name': '.MoharReminderReceiver', 'android:exported': 'true' },
      'intent-filter': [{ action: [
        { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
        { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
        { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
        { $: { 'android:name': 'android.intent.action.TIME_SET' } },
      ] }],
    });
    const permissions = mod.modResults.manifest['uses-permission'] ?? [];
    if (!permissions.some((p) => p.$['android:name'] === 'android.permission.RECEIVE_BOOT_COMPLETED')) {
      mod.modResults.manifest['uses-permission'] = [...permissions, { $: { 'android:name': 'android.permission.RECEIVE_BOOT_COMPLETED' } }];
    }
    return mod;
  });
  return withDangerousMod(config, ['android', async (mod) => {
    const packageName = mod.android.package;
    const target = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/java', ...packageName.split('.'));
    fs.mkdirSync(target, { recursive: true });
    for (const file of FILES) {
      const source = fs.readFileSync(path.join(__dirname, 'sms', file), 'utf8');
      fs.writeFileSync(path.join(target, file), source.replace('package com.samarpan.mohar', 'package ' + packageName));
    }
    return mod;
  }]);
};
