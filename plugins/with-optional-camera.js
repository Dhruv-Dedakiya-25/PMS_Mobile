const { withAndroidManifest } = require('expo/config-plugins');

/**
 * The camera permission makes Google Play treat a rear camera with autofocus as required, which hides the app
 * from tablets without one. Photos can also be picked from the gallery, so the camera is marked optional.
 */
const FEATURES = ['android.hardware.camera', 'android.hardware.camera.autofocus'];

module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults;
    const others = (manifest['uses-feature'] ?? []).filter((f) => !FEATURES.includes(f.$['android:name']));
    manifest['uses-feature'] = [...others, ...FEATURES.map((name) => ({ $: { 'android:name': name, 'android:required': 'false' } }))];
    return mod;
  });
