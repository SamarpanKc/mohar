// Re-applies Android build settings every time `expo prebuild` regenerates android/.
const { withAppBuildGradle, withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

// The ninja bundled with CMake 3.22 (AGP's default) fails on Windows paths over
// 260 characters, which React Native's codegen output exceeds. 3.31 ships ninja 1.12,
// which handles them. AGP downloads this version if it isn't installed.
const CMAKE_VERSION = '3.31.6';

const GRADLE_PROPERTIES = {
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
  'org.gradle.caching': 'true',
  // R8 renamed WorkManager's Room database (expo-background-task) and release builds
  // crashed on launch. Off until the Play Store build adds keep rules and is tested.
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

module.exports = (config) => withFasterGradle(withLibraryCmakeVersion(withCmakeVersion(config)));
