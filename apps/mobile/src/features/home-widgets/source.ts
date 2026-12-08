import Constants from 'expo-constants';
import {
  buildWidgetModel,
  DEFAULT_APP_SCHEME,
  emptyModel,
  type HomeWidgetModel,
  type WidgetInput,
  type WidgetState,
} from './model';

/**
 * What the widgets are fed: either the band's data, or why there is none.
 *
 * Kept as the *input* rather than a finished model so a renderer that runs
 * later (Android's headless task, iOS timeline entries at future midnights)
 * can work out "In 3 days" for its own moment.
 */
export type WidgetSource =
  | { kind: 'band'; input: WidgetInput }
  | { kind: 'empty'; state: Exclude<WidgetState, 'ready'> };

export function modelAt(source: WidgetSource, at: Date): HomeWidgetModel {
  // This build's own link scheme, so a widget tap opens this build and not
  // the staging or App Store one beside it.
  const scheme = Constants.expoConfig?.scheme;
  const appScheme = (Array.isArray(scheme) ? scheme[0] : scheme) ?? DEFAULT_APP_SCHEME;
  return source.kind === 'band'
    ? buildWidgetModel(source.input, at, appScheme)
    : emptyModel(source.state, at, appScheme);
}
