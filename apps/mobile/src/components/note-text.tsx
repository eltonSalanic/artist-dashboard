import { Linking, Text, View, type TextStyle } from "react-native";
import { parseNote, type NoteInline } from "@artist/shared";
import { notify } from "@artist/api-client";
import { face, spacing } from "@/theme";
import { PosterText, type PosterVariant } from "./poster-text";

/** The face for a run: Figtree has no synthetic bold or italic, so each mix is its own file. */
function runFont(run: NoteInline): TextStyle | undefined {
  if (run.bold && run.italic) return { fontFamily: face.boldItalic };
  if (run.bold) return { fontFamily: face.bold };
  if (run.italic) return { fontFamily: face.mediumItalic };
  return undefined;
}

function Runs({
  runs,
  variant,
  linkColor,
}: {
  runs: NoteInline[];
  variant: PosterVariant;
  linkColor: string;
}) {
  return runs.map((run, i) =>
    run.url ? (
      <PosterText
        key={i}
        variant={variant}
        color={linkColor}
        accessibilityRole="link"
        accessibilityHint="Opens in your browser"
        suppressHighlighting={false}
        onPress={() => {
          void Linking.openURL(run.url!).catch(() =>
            notify.error("Could not open the link. Try again."),
          );
        }}
        style={[{ textDecorationLine: "underline" }, runFont(run)]}
      >
        {run.text}
      </PosterText>
    ) : run.bold || run.italic ? (
      <Text key={i} style={runFont(run)}>
        {run.text}
      </Text>
    ) : (
      run.text
    ),
  );
}

/**
 * A note's text as it was written: bold and italic, bullet and numbered lists
 * (indented per level) and tappable links, both addresses typed in it and
 * words someone put a link on. A link opens in the browser; a tap anywhere
 * else falls through, so inside a pressable block (an item's note, which opens
 * its editor) it still opens the note.
 *
 * `numberOfLines` cuts it to that many blocks for a preview.
 */
export function NoteText({
  children,
  variant,
  color,
  linkColor,
  selectable,
  numberOfLines,
}: {
  children: string;
  variant: PosterVariant;
  color: string;
  linkColor: string;
  selectable?: boolean;
  numberOfLines?: number;
}) {
  const blocks = parseNote(children);
  const shown = numberOfLines ? blocks.slice(0, numberOfLines) : blocks;

  return (
    <View>
      {shown.map((block, i) => {
        const runs = (
          <Runs runs={block.inlines} variant={variant} linkColor={linkColor} />
        );
        if (block.kind === "paragraph") {
          return (
            <PosterText
              key={i}
              variant={variant}
              color={color}
              selectable={selectable}
            >
              {block.inlines.length > 0 ? runs : " "}
            </PosterText>
          );
        }
        const marker =
          block.list === "bullet"
            ? block.depth % 2 === 0
              ? "•"
              : "◦"
            : `${block.number}.`;
        return (
          <View
            key={i}
            style={{
              flexDirection: "row",
              paddingLeft: block.depth * spacing.md,
            }}
          >
            <PosterText
              variant={variant}
              color={color}
              style={{
                width: block.list === "bullet" ? spacing.md : spacing.lg,
              }}
              accessibilityElementsHidden
              importantForAccessibility="no"
            >
              {marker}
            </PosterText>
            <PosterText
              variant={variant}
              color={color}
              selectable={selectable}
              style={{ flex: 1 }}
            >
              {runs}
            </PosterText>
          </View>
        );
      })}
    </View>
  );
}
