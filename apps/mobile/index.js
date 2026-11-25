// The app's entry. Android home screen widgets render in a headless task,
// registered here at bundle load next to Expo Router, which starts the app as
// usual (package.json `main` used to be `expo-router/entry`).
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './src/features/home-widgets/android/task-handler';

if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);

import 'expo-router/entry';
