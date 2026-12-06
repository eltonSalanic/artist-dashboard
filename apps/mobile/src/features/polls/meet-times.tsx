import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  formatDuration,
  formatPollDay,
  formatSlot,
  recommendMeetTimes,
  type MeetOption,
  type PollDto,
} from "@artist/shared";
import { Icon } from "@/components/icon";
import { PosterText } from "@/components/poster-text";
import { AmountSlider } from "@/features/billing/amount-slider";
import { posterRadius, spacing, useTokens } from "@/theme";

/** The slider's stops: how long a time has to be to count. */
const SPANS = [30, 60, 90, 120, 180, 240];
const EVENT_WORD = {
  SHOW: "show",
  REHEARSAL: "rehearsal",
  MEETING: "meeting",
} as const;
const SPAN_LABELS = ["30m", "1h", "1.5h", "2h", "3h", "4h"];

/**
 * "Recommended Meet Times": when everyone who answered is free. With Find
 * Time on, a slider keeps only the times at least that long, and the list
 * follows it. An admin taps one to make it an event.
 */
export function MeetTimes({
  poll,
  onPick,
}: {
  poll: PollDto;
  /** Set for whoever may make the event; a tap opens the form with it filled in. */
  onPick?: (option: MeetOption) => void;
}) {
  const tokens = useTokens();
  const [span, setSpan] = useState(1);
  const result = recommendMeetTimes(
    poll,
    poll.invitees,
    poll.findTime ? SPANS[span] : undefined,
  );
  const everyone = result.free === result.answered;

  return (
    <View style={{ gap: spacing.sm }}>
      {poll.findTime ? (
        <View style={{ gap: spacing.xs }}>
          <PosterText variant="cardMeta" color={tokens.mutedForeground}>
            {`At least ${formatDuration(SPANS[span])}`}
          </PosterText>
          <AmountSlider
            labels={SPAN_LABELS}
            index={span}
            onChange={setSpan}
            ink={tokens.primary}
            soft={tokens.mutedForeground}
            fill={tokens.background}
          />
        </View>
      ) : null}

      {result.answered === 0 ? (
        <PosterText variant="body" color={tokens.mutedForeground}>
          Nobody has answered yet.
        </PosterText>
      ) : result.options.length === 0 ? (
        <PosterText variant="body" color={tokens.mutedForeground}>
          {poll.findTime
            ? "No time that long works for anyone yet. Try a shorter one."
            : "Nobody is free on any of these days yet."}
        </PosterText>
      ) : (
        <>
          <PosterText variant="cardMeta" color={tokens.mutedForeground}>
            {[
              everyone
                ? "Everyone who answered is free."
                : `Nothing works for everyone. These work for ${result.free} of ${result.answered}.`,
              result.answered < result.invited
                ? `${result.invited - result.answered} still to answer.`
                : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </PosterText>
          {onPick ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.xs,
              }}
            >
              <Icon
                name={{ sf: "hand.tap", md: "touch-app" }}
                size={16}
                color={tokens.primary}
              />
              <PosterText variant="cardMeta" color={tokens.primary}>
                {`Tap a time to create a ${EVENT_WORD[poll.eventType]} for it.`}
              </PosterText>
            </View>
          ) : null}
          {result.options.map((option) => (
            <Option
              key={`${option.day}-${option.start}`}
              option={option}
              tag={
                everyone
                  ? "Everyone"
                  : `${option.userIds.length} of ${result.answered}`
              }
              onPress={onPick ? () => onPick(option) : undefined}
            />
          ))}
        </>
      )}
    </View>
  );
}

function Option({
  option,
  tag,
  onPress,
}: {
  option: MeetOption;
  tag: string;
  onPress?: () => void;
}) {
  const tokens = useTokens();
  const when =
    option.start === null || option.end === null
      ? "Any time"
      : formatSlot({ start: option.start, end: option.end });
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${formatPollDay(option.day, { weekday: true })}, ${when}, ${tag}`}
      accessibilityHint={onPress ? "Creates an event at this time" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        padding: spacing.sm + 2,
        borderRadius: posterRadius.block,
        borderCurve: "continuous",
        backgroundColor: tokens.muted,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <PosterText variant="rowTitle" color={tokens.foreground}>
          {formatPollDay(option.day, { weekday: true })}
        </PosterText>
        <PosterText variant="cardMeta" color={tokens.mutedForeground}>
          {when}
        </PosterText>
      </View>
      <PosterText variant="meta" color={tokens.mutedForeground}>
        {tag}
      </PosterText>
      {onPress ? (
        <Icon
          name={{ sf: "plus.circle.fill", md: "add-circle" }}
          size={22}
          color={tokens.primary}
        />
      ) : null}
    </Pressable>
  );
}
