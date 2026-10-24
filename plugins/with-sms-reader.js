const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withMainApplication } = require('expo/config-plugins');

module.exports = function withSmsReader(config) {
  config = withMainApplication(config, (mod) => {
    const marker = 'PackageList(this).packages.apply {';
    if (!mod.modResults.contents.includes('add(MoharSmsPackage())')) {
      if (!mod.modResults.contents.includes(marker)) throw new Error('Mohar: unsupported MainApplication template');
      mod.modResults.contents = mod.modResults.contents.replace(marker, marker + '\n          add(MoharSmsPackage())');
    }
    return mod;
  });
  return withDangerousMod(config, ['android', async (mod) => {
    const packageName = mod.android.package;
    const target = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/java', ...packageName.split('.'));
    fs.mkdirSync(target, { recursive: true });
    for (const file of ['MoharSmsModule.kt', 'MoharSmsPackage.kt']) {
      const source = fs.readFileSync(path.join(__dirname, 'sms', file), 'utf8');
      fs.writeFileSync(path.join(target, file), source.replace('package com.samarpan.mohar', 'package ' + packageName));
    }
    return mod;
  }]);
};

