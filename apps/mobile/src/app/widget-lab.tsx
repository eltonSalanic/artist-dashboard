import { Stack } from 'expo-router';
import { WidgetLab } from '@/features/home-widgets/widget-lab';

/**
 * Dev-only tools for the home screen widgets: feed them a sample band, an
 * empty state, or the real band again; on Android, pin each widget and see
 * every layout in-app. Open with `artistdashboard-dev:///widget-lab` (the dev build's scheme). Renders
 * nothing in a release build.
 */
export default function WidgetLabScreen() {
  if (!__DEV__) return null;
  return (
    <>
      <Stack.Screen options={{ title: 'Widget lab' }} />
      <WidgetLab />
    </>
  );
}
