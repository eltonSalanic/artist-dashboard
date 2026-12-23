import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  DAY_CELLS,
  POLL_SLOT_MINUTES,
  answered,
  formatMinute,
  formatPollDay,
  heatColumn,
  inviteeLabel,
  type PollDto,
} from '@artist/shared';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { posterRadius, spacing, useScheme, useTokens } from '@/theme';
import { MONEY_COLORS } from '@/theme/money-colors';

const CELL = 16;
/** Shown when nobody has entered a time yet: an evening, when bands meet. */
const DEFAULT_RANGE = { from: 16, to: 46 };

/** A hex colour at an opacity, for the heat steps. */
function alpha(hex: string, a: number): string {
  const v = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${v}`;
}

/**
 * Everyone's availability as a heat map, two days at a time side by side, the
 * time of day down the left. The more people free in a half hour, the deeper
 * its colour; a half hour everyone who answered is free in is solid. Tap one
 * to see who.
 */
export function HeatMap({ poll }: { poll: PollDto }) {
  const tokens = useTokens();
  const green = MONEY_COLORS[useScheme()].positive;
  const people = answered(poll.invitees);
  const total = people.length;
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<{ day: string; cell: number } | null>(null);

  const columns = Object.fromEntries(poll.days.map((day) => [day, heatColumn(poll, people, day)]));

  // Only the hours anyone is free in, so the chart isn't mostly empty night.
  let from = DAY_CELLS;
  let to = 0;
  for (const cells of Object.values(columns)) {
    cells.forEach((ids, c) => {
      if (ids.length > 0) {
        from = Math.min(from, c);
        to = Math.max(to, c + 1);
      }
    });
  }
  if (from >= to) ({ from, to } = DEFAULT_RANGE);
  // Whole hours either side, so the axis reads 6 PM, not 6:30 PM.
  from = Math.max(0, from - (from % 2));
  to = Math.min(DAY_CELLS, to + (to % 2));

  const pages = Math.ceil(poll.days.length / 2);
  const shown = poll.days.slice(page * 2, page * 2 + 2);
  const rows = Array.from({ length: to - from }, (_, i) => from + i);
  const names = new Map(poll.invitees.map((i) => [i.userId, inviteeLabel(i)]));

  const pickedIds = picked ? (columns[picked.day]?.[picked.cell] ?? []) : [];

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Arrow
          dir="back"
          disabled={page === 0}
          onPress={() => {
            setPage(page - 1);
            setPicked(null);
          }}
        />
        <PosterText variant="caption" color={tokens.foreground}>
          {shown.map((d) => formatPollDay(d, { weekday: true })).join('  ·  ')}
        </PosterText>
        <Arrow
          dir="forward"
          disabled={page >= pages - 1}
          onPress={() => {
            setPage(page + 1);
            setPicked(null);
          }}
        />
      </View>

      <View style={{ flexDirection: 'row' }}>
        {/* The time of day, on the hour. */}
        <View style={{ width: 52 }}>
          <View style={{ height: 20 }} />
          {rows.map((c) => (
            <View key={c} style={{ height: CELL, justifyContent: 'flex-start' }}>
              {c % 2 === 0 ? (
                <PosterText variant="meta" color={tokens.mutedForeground} style={{ fontSize: 10, lineHeight: 12, marginTop: -6 }}>
                  {formatMinute(c * POLL_SLOT_MINUTES)}
                </PosterText>
              ) : null}
            </View>
          ))}
        </View>
        {shown.map((day) => (
          <View key={day} style={{ flex: 1, marginLeft: spacing.xs }}>
            <PosterText variant="label" color={tokens.mutedForeground} style={{ height: 20, textAlign: 'center' }}>
              {formatPollDay(day).toUpperCase()}
            </PosterText>
            <View
              style={{
                borderRadius: posterRadius.block,
                borderCurve: 'continuous',
                overflow: 'hidden',
                backgroundColor: tokens.muted,
              }}
            >
              {rows.map((c) => {
                const n = columns[day][c].length;
                const isPicked = picked?.day === day && picked.cell === c;
                return (
                  <Pressable
                    key={c}
                    accessibilityLabel={`${formatPollDay(day)} ${formatMinute(c * POLL_SLOT_MINUTES)}: ${n} of ${total} free`}
                    onPress={() => setPicked(isPicked ? null : { day, cell: c })}
                    style={{
                      height: CELL,
                      backgroundColor: n === 0 ? 'transparent' : alpha(green, 0.2 + (0.8 * n) / Math.max(1, total)),
                      borderTopWidth: c % 2 === 0 && c !== from ? 1 : 0,
                      borderTopColor: alpha(tokens.foreground, 0.08),
                      borderWidth: isPicked ? 2 : 0,
                      borderColor: tokens.foreground,
                    }}
                  />
                );
              })}
            </View>
          </View>
        ))}
        {shown.length === 1 ? <View style={{ flex: 1, marginLeft: spacing.xs }} /> : null}
      </View>

      <PosterText variant="cardMeta" color={tokens.mutedForeground}>
        {picked
          ? `${formatPollDay(picked.day, { weekday: true })}, ${formatMinute(picked.cell * POLL_SLOT_MINUTES)}: ${
              pickedIds.length === 0
                ? 'nobody is free'
                : `${pickedIds.map((id) => names.get(id) ?? 'Someone').join(', ')} (${pickedIds.length} of ${total})`
            }`
          : `Darker means more of the ${total} who answered are free. Tap a half hour to see who.`}
      </PosterText>
    </View>
  );
}

function Arrow({ dir, disabled, onPress }: { dir: 'back' | 'forward'; disabled: boolean; onPress: () => void }) {
  const tokens = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dir === 'back' ? 'Earlier days' : 'Later days'}
      disabled={disabled}
      hitSlop={12}
      onPress={onPress}
      style={{ opacity: disabled ? 0.25 : 1, padding: spacing.xs }}
    >
      <Icon
        name={dir === 'back' ? { sf: 'chevron.left', md: 'chevron-left' } : { sf: 'chevron.right', md: 'chevron-right' }}
        size={18}
        color={tokens.foreground}
      />
    </Pressable>
  );
}
