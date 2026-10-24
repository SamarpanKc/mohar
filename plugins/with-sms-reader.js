const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');

const FILES = ['MoharSmsModule.kt', 'MoharSmsPackage.kt', 'MoharSmsReceiver.kt', 'MoharSmsTaskService.kt'];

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
