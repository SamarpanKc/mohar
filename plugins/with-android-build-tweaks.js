// Re-applies Android build settings every time `expo prebuild` regenerates android/.
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

// The ninja bundled with CMake 3.22 (AGP's default) fails on Windows paths over
// 260 characters, which React Native's codegen output exceeds. 3.31 ships ninja 1.12,
// which handles them. AGP downloads this version if it isn't installed.
const CMAKE_VERSION = '3.31.6';

const GRADLE_PROPERTIES = {
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
  'org.gradle.caching': 'true',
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

module.exports = (config) => withFasterGradle(withCmakeVersion(config));
