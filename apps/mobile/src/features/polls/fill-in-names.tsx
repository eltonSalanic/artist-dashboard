import { useState } from "react";
import { Pressable, View } from "react-native";
import { POLL_MAX_FILL_INS } from "@artist/shared";
import { FieldLabel } from "@/components/field-label";
import { Icon } from "@/components/icon";
import { PosterText } from "@/components/poster-text";
import { AddSomeonePill, NameBox } from "./add-name";
import { posterRadius, spacing, useTokens } from "@/theme";
import { withPending } from "./fill-in-list";

/**
 * The people outside the band a new poll asks. Only their names go in here:
 * Add someone opens a name box, its check adds the name as a pill. Once the poll is up,
 * its screen has a Send link button for each.
 */
export function FillInNames({
  names,
  onChange,
  draft,
  onChangeDraft,
}: {
  names: string[];
  onChange: (names: string[]) => void;
  draft: string;
  onChangeDraft: (draft: string) => void;
}) {
  const tokens = useTokens();
  const [open, setOpen] = useState(false);
  const full = names.length >= POLL_MAX_FILL_INS;
  const name = draft.trim();
  const add = () => {
    if (name === "") return;
    onChange(withPending(names, draft));
    onChangeDraft("");
    setOpen(false);
  };
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <FieldLabel hint={HINT}>Invite Others</FieldLabel>
      {names.length > 0 || (!open && !full) ? (
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}
        >
          {names.map((n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${n}`}
              hitSlop={4}
              onPress={() => onChange(names.filter((other) => other !== n))}
              style={({ pressed }) => ({
                minHeight: 36,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.xs,
                paddingLeft: spacing.md - 2,
                paddingRight: spacing.sm + 2,
                borderRadius: posterRadius.chip,
                borderCurve: "continuous",
                backgroundColor: tokens.foreground,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <PosterText
                variant="chip"
                numberOfLines={1}
                color={tokens.background}
                style={{ flexShrink: 1 }}
              >
                {n}
              </PosterText>
              <Icon
                name={{ sf: "xmark", md: "close" }}
                size={12}
                color={tokens.background}
              />
            </Pressable>
          ))}
          {!open && !full ? (
            <AddSomeonePill onPress={() => setOpen(true)} />
          ) : null}
        </View>
      ) : null}
      {open && !full ? (
        <NameBox
          draft={draft}
          onChangeDraft={onChangeDraft}
          onAdd={add}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

const HINT =
  "Find availability for people who aren’t in your Band Wall by sending them a link to answer in. Enter their name and invite them on the next page. No app download required.";
