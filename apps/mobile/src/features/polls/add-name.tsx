import { Pressable, View } from "react-native";
import { Icon } from "@/components/icon";
import { PosterText } from "@/components/poster-text";
import { TextInput } from "@/components/text-input";
import { posterInput, posterRadius, spacing, useTokens } from "@/theme";

/** The pill that opens a name box: on the new-poll form and an event's people. */
export function AddSomeonePill({ onPress }: { onPress: () => void }) {
  const tokens = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add someone"
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        paddingLeft: spacing.sm + 2,
        paddingRight: spacing.md - 2,
        borderRadius: posterRadius.chip,
        borderCurve: "continuous",
        backgroundColor: tokens.muted,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon
        name={{ sf: "plus", md: "add" }}
        size={14}
        color={tokens.foreground}
      />
      <PosterText variant="chip" numberOfLines={1} color={tokens.foreground}>
        Add someone
      </PosterText>
    </Pressable>
  );
}

/** A name box and its check. Return or the check adds; leaving it empty closes it. */
export function NameBox({
  draft,
  onChangeDraft,
  onAdd,
  onClose,
}: {
  draft: string;
  onChangeDraft: (draft: string) => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const tokens = useTokens();
  const name = draft.trim();
  const add = onAdd;
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}
    >
      <TextInput
        accessibilityLabel="Their name"
        placeholder="Their name"
        placeholderTextColor={tokens.mutedForeground}
        value={draft}
        onChangeText={onChangeDraft}
        autoFocus
        maxLength={60}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={add}
        onBlur={() => {
          if (name === "") onClose();
        }}
        style={[
          posterInput,
          {
            flex: 1,
            color: tokens.foreground,
            backgroundColor: tokens.muted,
            borderRadius: posterRadius.block,
            borderCurve: "continuous",
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm + 5,
          },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name === "" ? "Add" : `Add ${name}`}
        accessibilityState={{ disabled: name === "" }}
        disabled={name === ""}
        onPress={add}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 22,
          backgroundColor: name === "" ? tokens.muted : tokens.primary,
          opacity: name === "" ? 0.5 : pressed ? 0.7 : 1,
        })}
      >
        <Icon
          name={{ sf: "checkmark", md: "check" }}
          size={18}
          color={
            name === "" ? tokens.mutedForeground : tokens.primaryForeground
          }
        />
      </Pressable>
    </View>
  );
}
