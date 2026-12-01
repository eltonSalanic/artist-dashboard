'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Goals on Android. One provider, resizable: narrow shows the top goal as a
 * huge percentage, wide lists up to three goals with bars, tall puts the
 * band's overall progress on the Goals colour and lists up to six goals on
 * the page canvas (iOS's small, medium and large).
 *
 * Bars are two nested boxes with fixed dp widths worked out from the widget's
 * width, since a widget has no percentage sizes.
 */
export function GoalsAndroid({
  model,
  scheme,
  width,
  height,
  fewerRows = false,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
  /** Show fewer list rows on the large size, to free the corner for the mascot. */
  fewerRows?: boolean;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.goals];
  const goals = model.goals;
  const top = goals[0];
  const wide = width >= 250;
  const tall = height >= 280;

  const pct = (progress: number) => `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
  const caps = (text: string, color: string) => (
    <TextWidget text={text} maxLines={1} truncate="END" style={{ fontSize: 11, fontFamily: F.heavy, color: c(color), letterSpacing: 0.08 }} />
  );
  const bar = (progress: number, barWidth: number, barHeight: number, ink: string, track: string) => {
    const w = Math.max(0, Math.round(barWidth));
    const filled = Math.round(w * Math.max(0, Math.min(1, progress)));
    return (
      <FlexWidget style={{ width: w, height: barHeight, borderRadius: barHeight / 2, backgroundColor: c(track), flexDirection: 'row' }}>
        {filled > 0 ? (
          <FlexWidget style={{ width: Math.max(barHeight, filled), height: barHeight, borderRadius: barHeight / 2, backgroundColor: c(ink) }} />
        ) : null}
      </FlexWidget>
    );
  };

  if (model.state !== 'ready' || !top) {
    const ready = model.state === 'ready';
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.band }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {caps('GOALS', b.soft)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={ready ? 'No goals yet' : model.stateMessage ?? 'Open Band Wall'} maxLines={3} truncate="END" style={{ fontSize: 20, fontFamily: F.black, color: c(b.ink) }} />
          <TextWidget text={ready ? 'Set one for the month or year in Band Wall.' : model.bandName} maxLines={2} truncate="END" style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Inner width: the widget less 16dp padding each side.
  const inner = width - 32;

  if (!wide && !tall) {
    const more = goals.length - 1;
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: top.url }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {caps(`GOAL · ${top.periodLabel.toUpperCase()}`, b.soft)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={pct(top.progress)} style={{ fontSize: 48, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.04 }} />
          {bar(top.progress, inner, 6, b.ink, b.soft)}
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={top.title} maxLines={2} truncate="END" style={{ fontSize: 14, fontFamily: F.heavy, color: c(b.ink) }} />
          <TextWidget
            text={more > 0 ? `${top.progressLabel} · +${more} more` : top.progressLabel}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Bars leave room for a trailing "60%" (about 40dp plus a gap).
  const barWidth = inner - 48;

  if (!tall) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.band }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          {caps('GOALS', b.soft)}
          {caps(`${goals.length} OPEN`, b.soft)}
        </FlexWidget>
        {goals.slice(0, height >= 180 ? 3 : 2).map((goal) => (
          <FlexWidget
            key={goal.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: goal.url }}
            style={{ flexDirection: 'column', width: 'match_parent' }}
          >
            <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginBottom: 4 }}>
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget text={goal.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.heavy, color: c(b.ink) }} />
              </FlexWidget>
              <TextWidget text={goal.progressLabel} maxLines={1} style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft), marginLeft: 8 }} />
            </FlexWidget>
            <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
              {bar(goal.progress, barWidth, 6, b.ink, b.soft)}
              <TextWidget text={pct(goal.progress)} style={{ fontSize: 12, fontFamily: F.black, color: c(b.ink) }} />
            </FlexWidget>
          </FlexWidget>
        ))}
      </FlexWidget>
    );
  }

  // Tall: overall progress on the colour block, the list on the canvas.
  const done = goals.reduce((sum, g) => sum + g.done, 0);
  const total = goals.reduce((sum, g) => sum + g.total, 0);
  const overall = total === 0 ? 0 : done / total;
  const rows = Math.max(1, Math.min(fewerRows ? 3 : 6, Math.floor((height - 130) / 46)));

  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'column' }}>
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.band }}
        style={{ width: 'match_parent', backgroundColor: c(b.bg), borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, padding: 16, flexDirection: 'column' }}
      >
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          {caps('GOALS', b.soft)}
          {caps(model.bandName.toUpperCase(), b.soft)}
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <TextWidget text={pct(overall)} style={{ fontSize: 56, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.04 }} />
          <FlexWidget style={{ flexDirection: 'column', marginLeft: 10, marginBottom: 10 }}>
            <TextWidget text={total === 0 ? 'NO TASKS YET' : `${done} OF ${total} TASKS`} style={{ fontSize: 13, fontFamily: F.black, color: c(b.ink) }} />
            <TextWidget
              text={goals.length === 1 ? 'across 1 goal' : `across ${goals.length} goals`}
              style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ flex: 1, backgroundColor: c(p.canvas), borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, flexDirection: 'column', paddingHorizontal: 16, paddingTop: 8, width: 'match_parent' }}>
        {goals.slice(0, rows).map((goal, i) => (
          <FlexWidget
            key={goal.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: goal.url }}
            style={{ flexDirection: 'column', width: 'match_parent', paddingVertical: 6 }}
          >
            {i > 0 ? <FlexWidget style={{ width: 'match_parent', height: 1, backgroundColor: c(p.rule), marginBottom: 6 }} /> : null}
            <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginBottom: 4 }}>
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget text={goal.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.bold, color: c(p.ink) }} />
              </FlexWidget>
              <TextWidget
                text={`${goal.progressLabel} · ${goal.periodLabel}`}
                maxLines={1}
                style={{ fontSize: 12, fontFamily: F.semi, color: c(p.soft), marginLeft: 8 }}
              />
            </FlexWidget>
            <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
              {bar(goal.progress, barWidth, 5, b.bg, p.rule)}
              <TextWidget text={pct(goal.progress)} style={{ fontSize: 12, fontFamily: F.black, color: c(p.ink) }} />
            </FlexWidget>
          </FlexWidget>
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}
