import type { WidgetSource } from './source';

/** Platforms without home screen widgets (web, tests). See publish.ios.ts / publish.android.ts. */
export async function publishWidgets(_source: WidgetSource): Promise<void> {}
