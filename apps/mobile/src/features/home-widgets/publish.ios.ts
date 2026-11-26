import { nextMidnights, type HomeWidgetModel } from './model';
import { modelAt, type WidgetSource } from './source';
import { IOS_WIDGETS } from './ios';
import { mascotFolder } from './mascot-files';

/**
 * Hands every widget a timeline: the model for now, then one for each of the
 * next seven midnights, so "Tomorrow" becomes "Today" and countdowns tick over
 * while the app is closed. WidgetKit shows each entry at its date with no app
 * process; the timeline is replaced the next time the app publishes.
 */
export async function publishWidgets(source: WidgetSource): Promise<void> {
  const now = new Date();
  const dir = await mascotFolder();
  const entries = [now, ...nextMidnights(now, 7)].map((date) => ({
    date,
    props: withoutNulls(withMascotDir(modelAt(source, date), dir)) as HomeWidgetModel,
  }));
  for (const widget of IOS_WIDGETS) widget.updateTimeline(entries);
}

/**
 * The timeline is stored in the app group's UserDefaults, which only holds
 * property lists, and a property list has no null: one null anywhere made the
 * native call throw and no widget got data. Absent keys read as `undefined`
 * in the layouts, which compare with `== null` so either works.
 */
function withoutNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((v) => v !== null).map(withoutNulls);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== null && v !== undefined)
        .map(([k, v]) => [k, withoutNulls(v)]),
    );
  }
  return value;
}

function withMascotDir(model: HomeWidgetModel, dir: string | null): HomeWidgetModel {
  return { ...model, mascot: { ...model.mascot, dir } };
}
