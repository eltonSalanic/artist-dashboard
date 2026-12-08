# Home screen widgets

> **Status:** built for iPhone and Android, phone dev build tested on an iPhone (2026-12-01). Not in a store or `preview` build yet: EAS needs the app group and the widget extension registered first (see [Setup](#setup-for-eas-builds)).

Band Wall puts 13 widgets on the phone's home screen (and the iPhone's lock screen). They show the band you last had open, in that band's colours, and tapping one opens the matching screen in the app. There is no native code in the repo: iOS uses `expo-widgets` (SwiftUI from React components) and Android uses `react-native-android-widget`, both set up by config plugins.

## The widgets

| Widget | iPhone sizes | Android cells | What it shows |
|---|---|---|---|
| Next show | small, medium, large, lock screen (circular, rectangular, inline) | 2×2 | Days until the next show, venue and time; large lists the shows after it |
| Up next | medium, large | 4×2 | Shows, rehearsals and meetings, day by day |
| My tasks | small, medium, large, lock screen | 4×2 | Your open tasks, overdue and most urgent first |
| Reminders | small, medium | 2×2 | Your and the band's reminders |
| Focus | small, medium | 4×1 | The band's focus pin for the week, month or year |
| Goals | small, medium, large | 4×2 | Each goal's progress |
| Band money | small, medium | 2×2 | Band fund, this month in and out, what you're owed |
| Activity | medium, large | 4×2 | What bandmates did last |
| Inbox | small, medium, lock screen | 2×2 | Unread mentions and paybacks |
| Band notes | medium, large | 4×2 | The band's latest titled notes |
| Band at a glance | medium, large | 4×3 | Next show, tasks, money and inbox together |
| Next rehearsal | small, lock screen | 2×2 | When and where the band rehearses next |
| Mascot | small, medium | 2×2 | Your mascot (picked on the You tab) cheering a close show or sulking at overdue tasks |

Decisions:

- **Colours follow the band.** Each widget uses the colour slot its card has on the hub (the band's theme, or the hub's default for that card), in light and dark.
- **The mascot stands in the corner.** On the large Next show, My tasks, Up next, Goals, Activity and Band notes, the picked mascot stands in the bottom right corner, and those lists show a row or two fewer so it never covers text. Bunz is drawn a little smaller than Dez because her pigtails make her read bigger.
- **No hyphens in widget copy.**
- **Signed out or no band:** the widgets say "Open Band Wall" (or that you're signed out) and open the app.

## How data reaches them

The app builds one snapshot and hands it to the OS; widgets never call the API.

1. `HomeWidgetSync` (mounted in the tab layout) reads the hub's queries for the current band and the picked mascot, and rebuilds the model when they change (debounced 1.5 s) and when the app goes to the background.
2. `buildWidgetModel()` (`apps/mobile/src/features/home-widgets/model.ts`) turns that into a plain model: text already worded, palette resolved, deep links built. It's the only place with logic, and it has Jest tests.
3. **iOS:** `publish.ios.ts` writes a timeline of the model for now and for each of the next 7 midnights, so "Tomorrow" becomes "Today" without the app running. The mascot PNGs are copied into the app group folder because widget images must be files. UserDefaults can't hold `null`, so nulls are stripped first.
4. **Android:** `publish.android.ts` stores the source in AsyncStorage and asks every widget to redraw. The OS also asks every 30 minutes, when relative dates are worked out again (`android/task-handler.tsx`, registered in `apps/mobile/index.js`).

Widget layouts are plain functions: the iOS ones are serialized into the extension, so they can't use imports, outer variables or hooks, and every file starts with `'use no memo'` to keep the React Compiler out.

## Changing widgets

- **Layout or wording:** a JS change. A dev build picks it up on reload; a store build needs an EAS Update or a new build.
- **Adding or removing a widget, or changing its sizes or names:** a native change (`home-widgets.config.js`), so a new build.
- **Where a tap goes:** each build opens its own link scheme (`artistdashboard`, `artistdashboard-staging`, `artistdashboard-dev`, set in `app.config.js`), so a widget on the dev build never opens the staging or App Store app. Changed 2026-12-08: builds from before that all shared `artistdashboard`, so the dev and staging builds need rebuilding to get their own.

The dev-only lab at `artistdashboard-dev://widget-lab` (the dev build's link scheme; staging is `artistdashboard-staging`, the App Store build `artistdashboard`) publishes sample data (`sample.ts`) so every widget can be screenshotted. Its parameters: `only`, `scheme`, `palette`, `mascot` (style) and `who` (`dez` or `bunz`). On Android it also lists every widget with a preview and a pin button.

## Setup for EAS builds

Before a `preview` or store build: register the app group (`group.com.bandwall.app`; staging builds use `group.com.bandwall.app.staging`, dev builds `group.com.bandwall.app.dev`) and the widget extension's bundle ID (`ExpoWidgetsTarget`) in the Apple developer account, and let EAS manage their provisioning profiles. Android needs nothing extra.
