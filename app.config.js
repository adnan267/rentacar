// Adds a growing build number (needed for every Play Store upload) on top of app.json.
// GitHub Actions sets VERSION_CODE to the run number.
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, versionCode: Number(process.env.VERSION_CODE) || config.android.versionCode },
});
