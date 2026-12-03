import { Fragment } from "react";
import { parseNote, type NoteInline } from "@artist/shared";

function Run({ run }: { run: NoteInline }) {
  let out: React.ReactNode = run.text;
  if (run.italic) out = <em>{out}</em>;
  if (run.bold) out = <strong className="font-semibold">{out}</strong>;
  if (run.url) {
    out = (
      <a
        href={run.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline underline-offset-2 hover:no-underline"
      >
        {out}
      </a>
    );
  }
  return out;
}

/**
 * A note's text as written: bold and italic, list items with a • or their
 * number (indented per level), and clickable links, both addresses typed in
 * it and words someone put a link on. Links open in a new tab. Lines are
 * joined with line breaks, so render it inside an element with
 * `whitespace-pre-wrap` that sets the text's style.
 */
export function LinkedText({ children }: { children: string }) {
  return parseNote(children).map((block, i) => (
    <Fragment key={i}>
      {i > 0 && "\n"}
      {block.kind === "item" &&
        `${"   ".repeat(block.depth)}${block.list === "bullet" ? "•" : `${block.number}.`} `}
      {block.inlines.map((run, j) => (
        <Run key={j} run={run} />
      ))}
    </Fragment>
  ));
}
