// Re-applies Android build settings every time `expo prebuild` regenerates android/.
const fs = require('fs');
const path = require('path');
const { withAppBuildGradle, withDangerousMod, withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

// The ninja bundled with CMake 3.22 (AGP's default) fails on Windows paths over
// 260 characters, which React Native's codegen output exceeds. 3.31 ships ninja 1.12,
// which handles them. AGP downloads this version if it isn't installed.
const CMAKE_VERSION = '3.31.6';

const GRADLE_PROPERTIES = {
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
  'org.gradle.caching': 'true',
  // R8 renamed WorkManager's Room database and release builds crashed on launch. The package that
  // brought it (expo-background-task) is gone; still off until a shrunk build is tested on a phone.
  'android.enableMinifyInReleaseBuilds': 'false',
};

function withCmakeVersion(config) {
  return withAppBuildGradle(config, (config) => {
    const gradle = config.modResults.contents;
    if (!gradle.includes('externalNativeBuild {')) {
      config.modResults.contents = gradle.replace(
        /^android \{/m,
        `android {\n    externalNativeBuild {\n        cmake {\n            version "${CMAKE_VERSION}"\n        }\n    }`,
      );
    }
    return config;
  });
}

// Native libraries build with their own CMake, and react-native-reanimated's release
// objects pass 260 characters too, so every library gets the same version as the app.
const LIBRARY_CMAKE = '// Native libraries use the app\'s CMake version (plugins/with-android-build-tweaks.js).';

function withLibraryCmakeVersion(config) {
  return withProjectBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes(LIBRARY_CMAKE)) {
      config.modResults.contents += `
${LIBRARY_CMAKE}
subprojects { project ->
  project.plugins.withId('com.android.library') {
    project.android.externalNativeBuild.cmake.version = '${CMAKE_VERSION}'
  }
}
`;
    }
    return config;
  });
}

// Release builds are signed with your upload key when ~/.gradle/gradle.properties names it
// (MOHAR_UPLOAD_STORE_FILE, _STORE_PASSWORD, _KEY_ALIAS, _KEY_PASSWORD). Without it they
// fall back to the debug key, so any checkout still builds. The key never lives in this repo.
const RELEASE_SIGNING = `        release {
            if (findProperty('MOHAR_UPLOAD_STORE_FILE')) {
                storeFile file(findProperty('MOHAR_UPLOAD_STORE_FILE'))
                storePassword findProperty('MOHAR_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('MOHAR_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('MOHAR_UPLOAD_KEY_PASSWORD')
            }
        }
`;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (config) => {
    let gradle = config.modResults.contents;
    if (gradle.includes('MOHAR_UPLOAD_STORE_FILE')) return config;
    gradle = gradle.replace(/signingConfigs \{\n/, (match) => match + RELEASE_SIGNING);
    // The release build type's signing line, not the debug one before it.
    gradle = gradle.replace(
      /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      "$1signingConfig findProperty('MOHAR_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
    config.modResults.contents = gradle;
    return config;
  });
}

function withFasterGradle(config) {
  return withGradleProperties(config, (config) => {
    for (const [key, value] of Object.entries(GRADLE_PROPERTIES)) {
      const existing = config.modResults.find((item) => item.type === 'property' && item.key === key);
      if (existing) existing.value = value;
      else config.modResults.push({ type: 'property', key, value });
    }
    return config;
  });
}

// Debug builds install beside the release app as "Mohar Dev" (com.samarpan.mohar.dev), so the
// dev client and Metro can run without removing the signed app or its data.
const DEV_APP_ID = `            applicationIdSuffix ".dev"
`;
const DEV_APP_NAME = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="app_name">Mohar Dev</string>
</resources>
`;

function withDevApp(config) {
  config = withAppBuildGradle(config, (config) => {
    const gradle = config.modResults.contents;
    if (gradle.includes('applicationIdSuffix ".dev"')) return config;
    config.modResults.contents = gradle.replace(/(buildTypes \{\s*\n\s*debug \{\n)/, (match) => match + DEV_APP_ID);
    return config;
  });
  return withDangerousMod(config, ['android', async (config) => {
    const values = path.join(config.modRequest.platformProjectRoot, 'app/src/debug/res/values');
    fs.mkdirSync(values, { recursive: true });
    fs.writeFileSync(path.join(values, 'strings.xml'), DEV_APP_NAME);
    return config;
  }]);
}

// expo-blur's Android library lays a grain texture over every blur, which shows as a speckled band
// with a hard edge. The app's own drawable of the same name wins, so a see-through one removes it.
const NO_GRAIN = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAADUlEQVR4nGNgGAUgAAABCAABgukLHQAAAABJRU5ErkJggg==';

function withCleanBlur(config) {
  return withDangerousMod(config, ['android', async (config) => {
    const drawable = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/drawable-nodpi');
    fs.mkdirSync(drawable, { recursive: true });
    fs.writeFileSync(path.join(drawable, 'blue_noise.png'), Buffer.from(NO_GRAIN, 'base64'));
    return config;
  }]);
}

module.exports = (config) => withCleanBlur(withDevApp(withFasterGradle(withReleaseSigning(withLibraryCmakeVersion(withCmakeVersion(config))))));
