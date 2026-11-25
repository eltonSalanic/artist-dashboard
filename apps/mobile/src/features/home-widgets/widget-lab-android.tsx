/** Only Android has an in-app preview and a pin prompt. See widget-lab-android.android.tsx. */
export function AndroidWidgetGallery(_props: { only?: string; scheme?: 'light' | 'dark' }) {
  return null;
}

/** Android only: asks the launcher to add a widget. */
export function pinWidget(_name: string) {}
