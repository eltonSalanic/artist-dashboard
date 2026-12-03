import { parseNoteText } from "@artist/shared";

/**
 * A note's text with its links clickable: addresses typed or pasted in it, and
 * words someone put a link on (`[words](url)`), shown as the words. Links open
 * in a new tab. Render inside the element that sets the text's style.
 */
export function LinkedText({ children }: { children: string }) {
  return parseNoteText(children).map((seg, i) =>
    seg.kind === "text" ? (
      seg.text
    ) : (
      <a
        key={i}
        href={seg.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline underline-offset-2 hover:no-underline"
      >
        {seg.text}
      </a>
    ),
  );
}
