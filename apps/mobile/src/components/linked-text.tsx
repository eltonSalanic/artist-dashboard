import { Linking, type TextProps } from 'react-native';
import { parseNoteText } from '@artist/shared';
import { notify } from '@artist/api-client';
import { PosterText, type PosterVariant } from './poster-text';

/**
 * A note's text with its links tappable: addresses typed or pasted in it, and
 * words someone put a link on (`[words](url)`), shown as the words. A link
 * opens in the browser, as an item's links do; the rest is plain text, and
 * stays selectable when the caller asks for it.
 *
 * A link is a nested `Text` with its own press, so inside a pressable block
 * (an item's note, which opens its editor) a tap on a link opens the link and
 * a tap anywhere else still opens the note.
 */
export function LinkedText({
  children,
  variant,
  color,
  linkColor,
  ...props
}: Omit<TextProps, 'children'> & {
  children: string;
  variant: PosterVariant;
  color: string;
  linkColor: string;
}) {
  const segments = parseNoteText(children);

  return (
    <PosterText variant={variant} color={color} {...props}>
      {segments.map((seg, i) =>
        seg.kind === 'text' ? (
          seg.text
        ) : (
          <PosterText
            key={i}
            variant={variant}
            color={linkColor}
            accessibilityRole="link"
            accessibilityHint="Opens in your browser"
            suppressHighlighting={false}
            onPress={() => {
              void Linking.openURL(seg.url).catch(() =>
                notify.error('Could not open the link. Try again.'),
              );
            }}
            style={{ textDecorationLine: 'underline' }}
          >
            {seg.text}
          </PosterText>
        ),
      )}
    </PosterText>
  );
}
