// Signs the release APK / AAB with the Xeon Net upload key when the GitHub secrets are set
// (RC_KEYSTORE = path to the .jks file, plus RC_KEYSTORE_PASSWORD, RC_KEY_ALIAS, RC_KEY_PASSWORD).
// Without them the build is signed with the normal test key, like before.
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = config => withAppBuildGradle(config, cfg => {
  let g = cfg.modResults.contents;
  if (g.includes('RC_KEYSTORE')) return cfg;
  g = g.replace(/signingConfigs\s*\{/, m => `${m}
        release {
            if (System.getenv('RC_KEYSTORE')) {
                storeFile file(System.getenv('RC_KEYSTORE'))
                storePassword System.getenv('RC_KEYSTORE_PASSWORD')
                keyAlias System.getenv('RC_KEY_ALIAS')
                keyPassword System.getenv('RC_KEY_PASSWORD')
            }
        }`);
  // in buildTypes.release: use the release key when it is there
  const i = g.indexOf('release {', g.indexOf('buildTypes'));
  if (i < 0) throw new Error('withReleaseSigning: buildTypes.release not found');
  const j = g.indexOf('signingConfig signingConfigs.debug', i);
  if (j < 0) throw new Error('withReleaseSigning: release signingConfig not found');
  g = g.slice(0, j) + "signingConfig System.getenv('RC_KEYSTORE') ? signingConfigs.release : signingConfigs.debug" + g.slice(j + 'signingConfig signingConfigs.debug'.length);
  cfg.modResults.contents = g;
  return cfg;
});
