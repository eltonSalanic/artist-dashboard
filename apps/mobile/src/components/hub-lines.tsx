import { View } from 'react-native';
import { spacing, useTokens } from '@/theme';
import type { HubCard, HubLine } from '@/features/board/use-hub-cards';
import { compactMoney, withAlpha } from '@/features/board/format';
import { useFit } from './hub-lines-fit';
import { PosterText } from './poster-text';

/**
 * The rows under a tall card's number, set as a ledger: hairline rules between
 * rows, money in a right-hand column with its sign and colour, and an event
 * with its weekday and day number stacked on the left like a gig poster's
 * date column. The list sits centred in the space under the number. Only the
 * rows that fit whole are drawn (`useFit`), so a row is never cut in half at
 * the card's edge; when some are left over a "Tap to see all" line says so
 * (the whole card opens its page).
 */
export function HubLines({
  card,
  lines,
  moneyInk,
}: {
  card: HubCard;
  lines: HubLine[];
  moneyInk: (tone: 'positive' | 'negative') => string;
}) {
  const tokens = useTokens();
  const rule = withAlpha(tokens.foreground, 0.12);
  const isMoney = card.widgetType === 'FINANCES';
  // The next event is already the card's big date: the list carries on after it.
  const rows = lines[0]?.startsAt ? lines.slice(1) : lines;
  const rowHeight = (line: HubLine) =>
    line.startsAt ? 36 : line.owed ? 34 : isMoney ? 25 : 24;
  const { onLayout, shown, more } = useFit(rows, rowHeight, { footer: FOOTER });

  return (
    <View onLayout={onLayout} style={{ flex: 1, marginTop: spacing.xs, justifyContent: 'center' }}>
      {shown.map((line, index) => (
        <View
          key={line.key}
          style={{
            height: rowHeight(line),
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            borderTopWidth: index === 0 ? 0 : 1,
            borderColor: rule,
          }}
        >
          {line.startsAt ? (
            <EventRow line={line} />
          ) : isMoney && line.tone ? (
            <MoneyRow line={line} ink={moneyInk(line.tone)} />
          ) : (
            <>
              <PosterText
                variant="cardMeta"
                color={tokens.foreground}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {line.text}
              </PosterText>
              {line.meta !== null && (
                <PosterText variant="cardMeta" color={tokens.mutedForeground} numberOfLines={1}>
                  {line.meta}
                </PosterText>
              )}
            </>
          )}
        </View>
      ))}
      {more && (
        <View
          style={{
            height: FOOTER,
            justifyContent: 'flex-end',
            borderTopWidth: shown.length > 0 ? 1 : 0,
            borderColor: rule,
          }}
        >
          <PosterText
            variant="cardMeta"
            color={tokens.mutedForeground}
            numberOfLines={1}
            style={{ fontSize: 11, lineHeight: 14 }}
          >
            Tap to see all
          </PosterText>
        </View>
      )}
    </View>
  );
}

/** The "Tap to see all" line under a list that didn't fit. */
const FOOTER = 20;

function MoneyRow({ line, ink }: { line: HubLine; ink: string }) {
  const tokens = useTokens();
  const sign = line.tone === 'positive' ? '+' : '−';
  return (
    <>
      <View style={{ flex: 1, minWidth: 0 }}>
        <PosterText variant="cardMeta" color={tokens.foreground} numberOfLines={1}>
          {line.text}
        </PosterText>
        {line.owed && (
          <PosterText
            variant="cardMeta"
            color={tokens.destructive}
            numberOfLines={1}
            style={{ fontSize: 10, lineHeight: 12 }}
          >
            owed back
          </PosterText>
        )}
      </View>
      <PosterText
        variant="chip"
        color={ink}
        numberOfLines={1}
        style={{ fontVariant: ['tabular-nums'], fontSize: 13 }}
      >
        {line.owed ? '' : sign}
        {compactMoney(line.amount ?? '')}
      </PosterText>
    </>
  );
}

function EventRow({ line }: { line: HubLine }) {
  const tokens = useTokens();
  const when = new Date(line.startsAt!);
  return (
    <>
      <View style={{ width: 28, alignItems: 'center' }}>
        <PosterText
          variant="cardMeta"
          color={tokens.mutedForeground}
          style={{ fontSize: 8, lineHeight: 10, letterSpacing: 0.6 }}
        >
          {when.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase()}
        </PosterText>
        <PosterText
          variant="caption"
          color={tokens.foreground}
          style={{ fontSize: 15, lineHeight: 18 }}
        >
          {when.getDate()}
        </PosterText>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <PosterText
          variant="chip"
          color={tokens.foreground}
          numberOfLines={1}
          style={{ fontSize: 13, lineHeight: 16 }}
        >
          {line.text}
        </PosterText>
        {line.place ? (
          <PosterText
            variant="cardMeta"
            color={tokens.mutedForeground}
            numberOfLines={1}
            style={{ fontSize: 11, lineHeight: 13 }}
          >
            {line.place}
          </PosterText>
        ) : null}
      </View>
    </>
  );
}
