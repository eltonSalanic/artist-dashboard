/**
 * The home screen widgets, declared once for both platforms' config plugins.
 *
 * iOS: `expo-widgets` generates one widget kind per entry in a WidgetKit
 * extension; `name` must match the `createWidget(name, …)` call in
 * `src/features/home-widgets/ios/`. Android: `react-native-android-widget`
 * generates one AppWidgetProvider per entry; `name` must match the key the
 * task handler in `src/features/home-widgets/android/` renders.
 *
 * Android cell sizes: a cell is roughly 70dp; `minWidth`/`minHeight` are what
 * the launcher reserves, `targetCell*` the size it is dropped in at, and every
 * widget can be resized to show its other layouts.
 */
const WIDGETS = [
  {
    name: 'NextShow',
    displayName: 'Next show',
    description: 'Days until your next show, where and when.',
    ios: ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'],
    android: { cells: [2, 2] },
  },
  {
    name: 'UpNext',
    displayName: 'Up next',
    description: "The band's shows, rehearsals and meetings, day by day.",
    ios: ['systemMedium', 'systemLarge'],
    android: { cells: [4, 2] },
  },
  {
    name: 'MyTodos',
    displayName: 'My tasks',
    description: 'Your open tasks, the most urgent first.',
    ios: ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryRectangular'],
    android: { cells: [4, 2] },
  },
  {
    name: 'Reminders',
    displayName: 'Reminders',
    description: "What you and the band asked to be reminded about.",
    ios: ['systemSmall', 'systemMedium'],
    android: { cells: [2, 2] },
  },
  {
    name: 'BandFocus',
    displayName: 'Focus',
    description: "The band's focus for the week, month or year.",
    ios: ['systemSmall', 'systemMedium'],
    android: { cells: [4, 1] },
  },
  {
    name: 'Goals',
    displayName: 'Goals',
    description: 'How far along each goal is.',
    ios: ['systemSmall', 'systemMedium', 'systemLarge'],
    android: { cells: [4, 2] },
  },
  {
    name: 'Money',
    displayName: 'Band money',
    description: "The band fund, this month's money and what you're owed.",
    ios: ['systemSmall', 'systemMedium'],
    android: { cells: [2, 2] },
  },
  {
    name: 'Activity',
    displayName: 'Activity',
    description: "What your bandmates did last.",
    ios: ['systemMedium', 'systemLarge'],
    android: { cells: [4, 2] },
  },
  {
    name: 'Inbox',
    displayName: 'Inbox',
    description: 'Mentions and paybacks waiting for you.',
    ios: ['systemSmall', 'systemMedium', 'accessoryCircular'],
    android: { cells: [2, 2] },
  },
  {
    name: 'Notes',
    displayName: 'Band notes',
    description: "The band's latest notes.",
    ios: ['systemMedium', 'systemLarge'],
    android: { cells: [4, 2] },
  },
  {
    name: 'BandGlance',
    displayName: 'Band at a glance',
    description: 'Next show, tasks, money and inbox in one place.',
    ios: ['systemMedium', 'systemLarge'],
    android: { cells: [4, 3] },
  },
  {
    name: 'NextRehearsal',
    displayName: 'Next rehearsal',
    description: 'When and where the band rehearses next.',
    ios: ['systemSmall', 'accessoryRectangular'],
    android: { cells: [2, 2] },
  },
  {
    name: 'Mascot',
    displayName: 'Mascot',
    description: 'Your mascot cheering on the next show, or sulking at overdue tasks.',
    ios: ['systemSmall', 'systemMedium'],
    android: { cells: [2, 2] },
  },
];

/** expo-widgets plugin options. */
function iosWidgetsPlugin() {
  return [
    'expo-widgets',
    {
      widgets: WIDGETS.map((w) => ({
        name: w.name,
        displayName: w.displayName,
        description: w.description,
        ios: { supportedFamilies: w.ios },
      })),
    },
  ];
}

/** react-native-android-widget plugin options. */
function androidWidgetsPlugin() {
  const dp = (cells) => `${cells * 70 - 30}dp`;
  return [
    'react-native-android-widget',
    {
      // Figtree, the app's poster face, copied into the APK's assets so the
      // widgets match the hub. Android widgets can name it by file name.
      fonts: ['900Black/Figtree_900Black', '800ExtraBold/Figtree_800ExtraBold', '700Bold/Figtree_700Bold', '600SemiBold/Figtree_600SemiBold'].map(
        (f) => `../../node_modules/@expo-google-fonts/figtree/${f}.ttf`,
      ),
      widgets: WIDGETS.map((w) => ({
        name: w.name,
        label: w.displayName,
        description: w.description,
        minWidth: dp(w.android.cells[0]),
        minHeight: dp(w.android.cells[1]),
        targetCellWidth: w.android.cells[0],
        targetCellHeight: w.android.cells[1],
        resizeMode: 'horizontal|vertical',
        // The OS asks for a fresh render every 30 minutes (its floor), which
        // is when relative words like "In 3 days" are worked out again.
        updatePeriodMillis: 1800000,
      })),
    },
  ];
}

module.exports = { WIDGETS, iosWidgetsPlugin, androidWidgetsPlugin };
