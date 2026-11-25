'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Band money on Android, on the band's Finances colour. Dropped 2×2 it shows
 * the band fund big with what you're owed (or this month's net) underneath;
 * wider, this month's in, out and net sit beside it (iOS's small and medium).
 *
 * The block is one flat colour, so a negative figure reads by its minus sign
 * and weight, never by red.
 */
export function MoneyAndroid({
  model,
  scheme,
  width,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.money];
  const money = model.money;
  const wide = width >= 250;

  const root = {
    height: 'match_parent' as const,
    width: 'match_parent' as const,
    backgroundColor: c(b.bg),
    borderRadius: RADIUS,
    padding: 16,
  };
  const caps = (text: string) => (
    <TextWidget text={text} maxLines={1} truncate="END" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />
  );

  if (model.state !== 'ready' || !money) {
    const ready = model.state === 'ready';
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.finances }}
        style={{ ...root, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {caps('BAND MONEY')}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={ready ? 'Money is admin-only' : model.stateMessage ?? 'Open Band Wall'}
            maxLines={3}
            truncate="END"
            style={{ fontSize: 20, fontFamily: F.black, color: c(b.ink) }}
          />
          <TextWidget
            text={ready ? 'Ask an admin if you need to see the band fund.' : model.bandName}
            maxLines={2}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Shrink the figure as it gets longer, since Android has no scale-to-fit.
  const fundSize = (max: number) => {
    const len = money.bandFundShort.length;
    return len <= 7 ? max : len <= 9 ? Math.round(max * 0.8) : len <= 11 ? Math.round(max * 0.66) : Math.round(max * 0.55);
  };
  const fund = (max: number) => (
    <TextWidget
      text={money.bandFundShort}
      maxLines={1}
      style={{
        fontSize: fundSize(max),
        fontFamily: F.black,
        color: c(money.bandFundNegative ? b.ink : b.accent),
        letterSpacing: -0.03,
      }}
    />
  );

  const footer = money.owedToMe ? (
    <FlexWidget style={{ flexDirection: 'column' }}>
      {caps('OWED TO YOU')}
      <TextWidget text={money.owedToMe} maxLines={1} style={{ fontSize: 17, fontFamily: F.black, color: c(b.ink) }} />
    </FlexWidget>
  ) : (
    <FlexWidget style={{ flexDirection: 'column' }}>
      {caps(`${money.monthLabel.toUpperCase()} NET`)}
      <TextWidget
        text={money.monthNet}
        maxLines={1}
        style={{ fontSize: 17, fontFamily: money.monthNetNegative ? F.black : F.bold, color: c(b.ink) }}
      />
    </FlexWidget>
  );

  if (!wide) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: money.url }}
        style={{ ...root, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {caps('BAND FUND')}
        <FlexWidget style={{ flexDirection: 'column' }}>
          {fund(38)}
          {money.bandFundNegative ? (
            <TextWidget text="OVERDRAWN" style={{ fontSize: 11, fontFamily: F.black, color: c(b.ink), letterSpacing: 0.06 }} />
          ) : null}
        </FlexWidget>
        {footer}
      </FlexWidget>
    );
  }

  const row = (label: string, value: string, strong: boolean) => (
    <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
      {caps(label)}
      <TextWidget text={value} maxLines={1} style={{ fontSize: 16, fontFamily: strong ? F.black : F.bold, color: c(b.ink) }} />
    </FlexWidget>
  );
  const rule = <FlexWidget style={{ width: 'match_parent', height: 1, backgroundColor: c(b.soft) }} />;

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: money.url }}
      style={{ ...root, flexDirection: 'row' }}
    >
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between', marginRight: 16 }}>
        {caps('BAND FUND')}
        <FlexWidget style={{ flexDirection: 'column' }}>
          {fund(36)}
          <TextWidget
            text={money.bandFundNegative ? 'Overdrawn' : model.bandName}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
        {money.owedToMe ? (
          <TextWidget
            text={`OWED TO YOU ${money.owedToMe}`}
            maxLines={1}
            style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.bg), backgroundColor: c(b.ink), borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}
          />
        ) : (
          <TextWidget
            text={money.owedByBand ? `Band owes ${money.owedByBand}` : 'Nobody is owed'}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        )}
      </FlexWidget>
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
        {caps(money.monthLabel.toUpperCase())}
        {row('IN', money.monthIn, false)}
        {rule}
        {row('OUT', money.monthOut, false)}
        {rule}
        {row('NET', money.monthNet, true)}
      </FlexWidget>
    </FlexWidget>
  );
}
