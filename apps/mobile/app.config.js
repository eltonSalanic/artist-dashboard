/**
 * app.json, plus what depends on the environment:
 *
 * 1. The app variant (APP_VARIANT). The dev client and the staging (`preview`)
 *    build each get their own bundle ID and name, so all three can sit on one
 *    phone instead of replacing each other. eas.json sets APP_VARIANT per
 *    build profile; the local `npm run ios` / `npm start` scripts set
 *    `development`. Unset means production, i.e. exactly what app.json says.
 *
 *    | Variant     | Name                | iOS bundle ID / Android package | Link scheme             |
 *    |-------------|---------------------|---------------------------------|-------------------------|
 *    | production  | Band Wall           | com.bandwall.app                | artistdashboard         |
 *    | staging     | Band Wall (Staging) | com.bandwall.app.staging        | artistdashboard-staging |
 *    | development | Band Wall (Dev)     | com.bandwall.app.dev            | artistdashboard-dev     |
 *
 *    Each build has its own link scheme: with one shared scheme, iOS hands a
 *    link (a widget tap, the tunnel's QR code) to whichever build it likes.
 *
 *    A new bundle ID needs its own Google iOS OAuth client and RevenueCat app,
 *    and the API it talks to must have a matching APPLE_BUNDLE_ID (local:
 *    .dev, staging: .staging), or Apple and Google sign-in fail.
 *
 * 2. Google sign-in's native setup, which needs the iOS OAuth client ID turned
 *    around into the URL scheme Google's sheet returns to. Without the ID there
 *    is no Google button, so the plugin is left out (docs/sign-in.md).
 */
const { iosWidgetsPlugin, androidWidgetsPlugin } = require('./home-widgets.config');

const VARIANTS = {
  production: { name: 'Band Wall', id: 'com.bandwall.app', scheme: 'artistdashboard' },
  staging: { name: 'Band Wall (Staging)', id: 'com.bandwall.app.staging', scheme: 'artistdashboard-staging' },
  development: { name: 'Band Wall (Dev)', id: 'com.bandwall.app.dev', scheme: 'artistdashboard-dev' },
};

module.exports = ({ config }) => {
  const variantName = process.env.APP_VARIANT || 'production';
  const variant = VARIANTS[variantName];
  if (!variant) {
    throw new Error(`Unknown APP_VARIANT "${variantName}" (${Object.keys(VARIANTS).join(', ')})`);
  }

  const result = {
    ...config,
    name: variant.name,
    scheme: variant.scheme,
    ios: { ...config.ios, bundleIdentifier: variant.id },
    android: { ...config.android, package: variant.id },
    // 3. Home screen widgets (home-widgets.config.js). The iOS extension and its
    //    app group take the variant's bundle ID, so the dev build's widgets
    //    never read the TestFlight build's data.
    plugins: [...config.plugins, iosWidgetsPlugin(), androidWidgetsPlugin()],
  };

  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!iosClientId) return result;
  const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace('.apps.googleusercontent.com', '')}`;
  return {
    ...result,
    plugins: [...result.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
