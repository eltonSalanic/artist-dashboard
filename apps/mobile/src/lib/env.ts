/**
 * Runtime configuration.
 *
 * `EXPO_PUBLIC_*` variables are **inlined by Babel at bundle time**, so every
 * one has to be referenced by its literal name — `process.env[name]` reads
 * nothing. That is why this file repeats itself rather than looping.
 *
 * Everything here is public by nature (it ships inside the bundle). Server-only
 * secrets never appear here; files come from short-lived signed R2 links the API
 * hands out, which a phone reaches directly on any network.
 */

import Constants from 'expo-constants';
import { parseAppEnv } from '@artist/shared';
import { urlOnDevHost } from './dev-host';

/** The port `npm run dev` serves the API on. */
const API_PORT = 3001;
const metroHost = __DEV__ ? Constants.expoConfig?.hostUri : undefined;

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing ${name}. Copy apps/mobile/.env.example to apps/mobile/.env and ` +
        `fill it in — a phone cannot reach localhost, so this must be your ` +
        `machine's LAN address (in a dev build it defaults to Metro's).`,
    );
  }
  return value;
}

/** `apiFetch` concatenates paths onto the base URL, so a trailing slash would double up. */
function origin(name: string, value: string | undefined): string {
  return required(name, value).replace(/\/+$/, '');
}

/**
 * A URL set in `.env` (or by `tunnel.sh`) wins. Left out, a dev build points at
 * the machine serving Metro, so changing networks needs only a fresh scan.
 */
export const env = {
  /** Origin of the NestJS API, no trailing slash. */
  apiUrl: origin(
    'EXPO_PUBLIC_API_URL',
    process.env.EXPO_PUBLIC_API_URL || urlOnDevHost(metroHost, API_PORT),
  ),
  /**
   * development | staging | production, set per build profile in eas.json.
   * Tags error reports so a staging build's crashes never mix with prod's.
   */
  appEnv: parseAppEnv(process.env.EXPO_PUBLIC_APP_ENV),
  /**
   * RevenueCat public SDK key for this platform (docs/billing.md). Unset hides
   * subscription buying; a `test_` key uses RevenueCat's Test Store.
   */
  revenueCatKey:
    (process.env.EXPO_OS === 'ios'
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
      : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY) || null,
  /**
   * Google sign-in's OAuth client IDs (docs/sign-in.md). The Web one is what
   * Android asks Google for a token for; iOS also needs its own. Unset hides
   * the Google button.
   */
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || null,
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || null,
} as const;
