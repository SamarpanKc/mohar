const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withMainApplication } = require('expo/config-plugins');

module.exports = function withSmsReader(config) {
  config = withMainApplication(config, (mod) => {
    const marker = 'PackageList(this).packages.apply {';
    if (!mod.modResults.contents.includes('add(TrackFlowSmsPackage())')) {
      if (!mod.modResults.contents.includes(marker)) throw new Error('TrackFlow: unsupported MainApplication template');
      mod.modResults.contents = mod.modResults.contents.replace(marker, marker + '\n          add(TrackFlowSmsPackage())');
    }
    return mod;
  });
  return withDangerousMod(config, ['android', async (mod) => {
    const packageName = mod.android.package;
    const target = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/java', ...packageName.split('.'));
    fs.mkdirSync(target, { recursive: true });
    for (const file of ['TrackFlowSmsModule.kt', 'TrackFlowSmsPackage.kt']) {
      const source = fs.readFileSync(path.join(__dirname, 'sms', file), 'utf8');
      fs.writeFileSync(path.join(target, file), source.replace('package com.samarpan.trackflow', 'package ' + packageName));
    }
    return mod;
  }]);
};

