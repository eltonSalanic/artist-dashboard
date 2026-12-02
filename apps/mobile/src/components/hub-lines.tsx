import { View } from 'react-native';
import { spacing, useTokens } from '@/theme';
import type { HubCard, HubLine } from '@/features/board/use-hub-cards';
import { useFit } from './hub-lines-fit';
import { PosterText } from './poster-text';

/**
 * Variant A, "Ledger": the rows under a tall card's number read like a
 * printed ledger. Hairline rules spread the rows down the whole card, money
 * sits in a right-hand column with its sign and colour, and an event gets a
 * stacked weekday and day number on the left like a gig poster's date column.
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
  const { onLayout, shown } = useFit(rows, rowHeight);

  return (
    <View onLayout={onLayout} style={{ flex: 1, marginTop: spacing.xs }}>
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
    </View>
  );
}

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

/** "$850.00" → "$850": whole amounts drop their cents to fit a narrow card. */
export function compactMoney(amount: string): string {
  return amount.replace(/\.00$/, '');
}

/** A `#rrggbb` token at an opacity, for rules and tints that follow the card. */
export function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}
