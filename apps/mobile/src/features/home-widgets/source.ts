import { buildWidgetModel, emptyModel, type HomeWidgetModel, type WidgetInput, type WidgetState } from './model';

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
  return source.kind === 'band' ? buildWidgetModel(source.input, at) : emptyModel(source.state, at);
}
