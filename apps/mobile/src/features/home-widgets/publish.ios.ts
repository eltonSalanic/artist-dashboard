import { nextMidnights } from './model';
import { modelAt, type WidgetSource } from './source';
import { IOS_WIDGETS } from './ios';

/**
 * Hands every widget a timeline: the model for now, then one for each of the
 * next seven midnights, so "Tomorrow" becomes "Today" and countdowns tick over
 * while the app is closed. WidgetKit shows each entry at its date with no app
 * process; the timeline is replaced the next time the app publishes.
 */
export async function publishWidgets(source: WidgetSource): Promise<void> {
  const now = new Date();
  const entries = [now, ...nextMidnights(now, 7)].map((date) => ({ date, props: modelAt(source, date) }));
  for (const widget of IOS_WIDGETS) widget.updateTimeline(entries);
}
