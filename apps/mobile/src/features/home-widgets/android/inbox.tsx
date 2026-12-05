'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Inbox on Android. Dropped 2×2 it is the count, huge, with who sent the
 * latest; wider, the two latest sit beside the count; taller still, up to
 * four (iOS's small and medium, plus room when the launcher gives it).
 */
export function InboxAndroid({
  model,
  scheme,
  width,
  height,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.inbox];
  const inbox = model.inbox;
  const count = inbox.count;
  const latest = inbox.items[0];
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
  const kindLabel = (kind: string) =>
    kind === 'MENTION' ? 'MENTION' : kind === 'PAYBACK' ? 'OWED' : kind === 'POLL' ? 'AVAILABILITY' : 'PAID BACK';
  const verb = (kind: string) =>
    kind === 'MENTION'
      ? 'mentioned you'
      : kind === 'PAYBACK'
        ? 'paid · owed back'
        : kind === 'POLL'
          ? 'asked when you’re free'
          : 'paid you back';
  const countText = count > 99 ? '99+' : String(count);
  const unit = count === 0 ? 'ALL CLEAR' : 'WAITING';

  if (model.state !== 'ready') {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.app }}
        style={{ ...root, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {caps('INBOX')}
        <TextWidget text={model.stateMessage ?? 'Open Band Wall'} maxLines={4} truncate="END" style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }} />
      </FlexWidget>
    );
  }

  const bigCount = (size: number) => (
    <FlexWidget style={{ flexDirection: 'column' }}>
      <TextWidget text={countText} style={{ fontSize: size, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.04 }} />
      <TextWidget text={unit} style={{ fontSize: 13, fontFamily: F.black, color: c(b.ink), letterSpacing: 0.04 }} />
    </FlexWidget>
  );

  if (!wide) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: latest?.url ?? model.urls.inbox }}
        style={{ ...root, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {caps('INBOX')}
        {bigCount(56)}
        {latest ? (
          <FlexWidget style={{ flexDirection: 'column' }}>
            <TextWidget text={latest.actor} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.heavy, color: c(b.ink) }} />
            <TextWidget
              text={`${verb(latest.kind)} · ${latest.ago}`}
              maxLines={1}
              truncate="END"
              style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
            />
          </FlexWidget>
        ) : (
          <TextWidget text="Nothing waiting for you." maxLines={2} style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
        )}
      </FlexWidget>
    );
  }

  const shown = height >= 280 ? 4 : 2;
  const items = inbox.items.slice(0, shown);

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: model.urls.inbox }}
      style={{ ...root, flexDirection: 'row' }}
    >
      <FlexWidget style={{ width: 96, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
        {caps('INBOX')}
        {bigCount(56)}
      </FlexWidget>
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: items.length === 0 ? 'center' : 'flex-start', marginLeft: 14 }}>
        {items.length === 0 ? (
          <FlexWidget style={{ flexDirection: 'column' }}>
            <TextWidget text="All caught up" maxLines={1} style={{ fontSize: 20, fontFamily: F.black, color: c(b.ink) }} />
            <TextWidget text="Mentions and paybacks land here." maxLines={2} style={{ fontSize: 13, fontFamily: F.semi, color: c(b.soft) }} />
          </FlexWidget>
        ) : (
          items.map((item, i) => {
            const mention = item.kind === 'MENTION' && item.excerpt !== '';
            return (
              <FlexWidget
                key={item.id}
                clickAction="OPEN_URI"
                clickActionData={{ uri: item.url }}
                style={{ flexDirection: 'column', width: 'match_parent', marginTop: i > 0 ? 6 : 0 }}
              >
                {i > 0 ? <FlexWidget style={{ width: 'match_parent', height: 1, backgroundColor: c(b.soft), marginBottom: 6 }} /> : null}
                <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
                  {caps(kindLabel(item.kind))}
                  <TextWidget text={item.ago} maxLines={1} style={{ fontSize: 11, fontFamily: F.semi, color: c(b.soft) }} />
                </FlexWidget>
                <TextWidget
                  text={mention ? item.excerpt : item.title}
                  maxLines={1}
                  truncate="END"
                  style={{ fontSize: 14, fontFamily: F.heavy, color: c(b.ink) }}
                />
                <TextWidget
                  text={mention ? `${item.actor} · ${item.title}` : item.actor}
                  maxLines={1}
                  truncate="END"
                  style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
                />
              </FlexWidget>
            );
          })
        )}
        {count > items.length && items.length > 0 ? (
          <TextWidget
            text={`+${count - items.length} MORE`}
            style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.06, marginTop: 6 }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
