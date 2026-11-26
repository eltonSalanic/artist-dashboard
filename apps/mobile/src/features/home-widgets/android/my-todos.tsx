'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * My to-dos on Android. One provider, resizable: narrow shows the open count
 * and the top task (iOS small), the 4×2 drop puts the count beside the top
 * three tasks with a "+" (iOS medium), and taller lists up to six tasks on the
 * canvas under a header block (iOS large).
 */
export function MyTodosAndroid({
  model,
  scheme,
  width,
  height,
  reserveRight = 0,
  fewerRows = false,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
  /** Room kept free on the right for the mascot (see mascot-corner.tsx). */
  reserveRight?: number;
  /** Show one list row fewer on the large size, to free the corner for the mascot. */
  fewerRows?: boolean;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.todos];
  const wide = width >= 250;
  const tall = height >= 280;
  const todos = model.todos;
  const top = todos.items[0];
  const ready = model.state === 'ready';
  const pressing = [
    todos.overdue > 0 ? `${todos.overdue} overdue` : '',
    todos.dueToday > 0 ? `${todos.dueToday} today` : '',
  ]
    .filter((part) => part !== '')
    .join(' · ');

  const label = (text: string, color: string) => (
    <TextWidget text={text} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(color), letterSpacing: 0.08 }} />
  );
  const dot = (color: string) => <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c(color) }} />;
  const plus = (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: model.urls.newTask }}
      style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c(b.ink), justifyContent: 'center', alignItems: 'center' }}
    >
      <TextWidget text="+" style={{ fontSize: 18, fontFamily: F.black, color: c(b.bg) }} />
    </FlexWidget>
  );
  const header = (withPlus: boolean) => (
    <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
      {label('MY TASKS', b.soft)}
      {withPlus ? plus : null}
    </FlexWidget>
  );
  const count = (size: number) => (
    <FlexWidget style={{ flexDirection: 'column' }}>
      <TextWidget text={String(todos.open)} style={{ fontSize: size, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.04 }} />
      <TextWidget text="OPEN" style={{ fontSize: Math.round(size * 0.24), fontFamily: F.black, color: c(b.ink), letterSpacing: 0.04 }} />
    </FlexWidget>
  );
  const pressingLine =
    pressing !== '' ? (
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        {todos.overdue > 0 ? dot(p.danger) : null}
        <TextWidget
          text={pressing}
          maxLines={1}
          style={{ fontSize: 12, fontFamily: F.heavy, color: c(b.ink), marginLeft: todos.overdue > 0 ? 5 : 0 }}
        />
      </FlexWidget>
    ) : null;
  const shell = {
    height: 'match_parent' as const,
    width: 'match_parent' as const,
    backgroundColor: c(b.bg),
    borderRadius: RADIUS,
    padding: 16,
    paddingRight: 16 + reserveRight,
  };

  if (!ready || todos.open === 0) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: ready ? model.urls.newTask : model.urls.app }}
        style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {header(ready && wide)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={ready ? 'All clear' : model.stateMessage ?? 'Open Band Wall'}
            maxLines={3}
            truncate="END"
            style={{ fontSize: ready ? 26 : 18, fontFamily: F.black, color: c(b.ink) }}
          />
          <TextWidget text={ready ? 'Nothing on your plate' : model.bandName} maxLines={1} style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
        </FlexWidget>
      </FlexWidget>
    );
  }

  if (!wide) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: top?.url ?? model.urls.app }}
        style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label('MY TASKS', b.soft)}
        {count(52)}
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
          {pressingLine}
          {top ? (
            <TextWidget text={top.title} maxLines={1} truncate="END" style={{ fontSize: 13, fontFamily: F.semi, color: c(pressingLine ? b.soft : b.ink) }} />
          ) : null}
        </FlexWidget>
      </FlexWidget>
    );
  }

  if (!tall) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: top?.url ?? model.urls.app }}
        style={{ ...shell, flexDirection: 'row' }}
      >
        <FlexWidget style={{ width: 104, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
          {label('MY TASKS', b.soft)}
          {count(48)}
          {pressingLine ?? <FlexWidget style={{ height: 1 }} />}
        </FlexWidget>
        <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', marginLeft: 12 }}>
          <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
            {label(todos.open > 3 ? `TOP 3 OF ${todos.open}` : 'UP FIRST', b.soft)}
            {plus}
          </FlexWidget>
          {todos.items.slice(0, 3).map((row) => (
            <FlexWidget
              key={row.id}
              clickAction="OPEN_URI"
              clickActionData={{ uri: row.url }}
              style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginTop: 6 }}
            >
              {dot(row.overdue ? p.danger : row.urgent ? b.ink : b.soft)}
              <FlexWidget style={{ flex: 1, marginLeft: 7 }}>
                <TextWidget text={row.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.bold, color: c(b.ink) }} />
              </FlexWidget>
              {row.due !== null ? (
                <TextWidget
                  text={row.due}
                  maxLines={1}
                  style={{ fontSize: 12, fontFamily: row.overdue ? F.black : F.semi, color: c(row.overdue ? b.ink : b.soft), marginLeft: 6 }}
                />
              ) : null}
            </FlexWidget>
          ))}
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Tall: header block, then the list on the canvas.
  const rows = Math.max(3, Math.min(8, Math.floor((height - 150) / 38))) - (fewerRows ? 1 : 0);
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'column' }}>
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: top?.url ?? model.urls.app }}
        style={{ width: 'match_parent', backgroundColor: c(b.bg), borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, padding: 16, flexDirection: 'column' }}
      >
        {header(true)}
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', width: 'match_parent' }}>
          {count(56)}
          <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
            {pressingLine}
            <TextWidget text={model.bandName} maxLines={1} style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ flex: 1, backgroundColor: c(p.canvas), borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, flexDirection: 'column', paddingHorizontal: 16, paddingRight: 16 + reserveRight, paddingTop: 6, width: 'match_parent' }}>
        {todos.items.slice(0, rows).map((row) => (
          <FlexWidget
            key={row.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: row.url }}
            style={{ flexDirection: 'column', width: 'match_parent' }}
          >
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: 8 }}>
              {dot(row.overdue ? p.danger : row.urgent ? p.ink : p.rule)}
              <FlexWidget style={{ flex: 1, marginLeft: 10 }}>
                <TextWidget
                  text={row.title}
                  maxLines={1}
                  truncate="END"
                  style={{ fontSize: 15, fontFamily: row.urgent ? F.heavy : F.bold, color: c(p.ink) }}
                />
              </FlexWidget>
              {row.due !== null ? (
                <TextWidget
                  text={row.due}
                  maxLines={1}
                  style={{ fontSize: 12, fontFamily: row.overdue ? F.heavy : F.semi, color: c(row.overdue ? p.danger : p.soft), marginLeft: 6 }}
                />
              ) : null}
            </FlexWidget>
            <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: c(p.rule) }} />
          </FlexWidget>
        ))}
        {todos.open > rows ? (
          <TextWidget
            text={`+${todos.open - rows} MORE IN THE APP`}
            style={{ fontSize: 11, fontFamily: F.heavy, color: c(p.soft), letterSpacing: 0.08, marginTop: 8 }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
