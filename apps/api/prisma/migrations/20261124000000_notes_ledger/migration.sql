-- The Notes widget becomes a ledger of the band's own titled notes: Note rows
-- with no parent. Its single rich-text document (CustomWidgetContent, a
-- TipTap JSON doc) is carried over as the band's first note, as plain text,
-- and the table goes.

-- A note may now hang off nothing (a band note), but never off two things.
ALTER TABLE "Note" DROP CONSTRAINT "Note_one_parent";
ALTER TABLE "Note" ADD CONSTRAINT "Note_one_parent" CHECK (num_nonnulls("taskId", "eventId", "goalId", "reminderId") <= 1);

-- TipTap JSON to plain text: each paragraph, heading or code block is a line,
-- a list item starts with "- ", a hard break is a line break. Formatting
-- (bold, links, headings' size) is dropped. Only used by this migration.
CREATE FUNCTION "_tiptap_plain_text"(node jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  kind text := node ->> 'type';
  out text;
BEGIN
  IF kind = 'text' THEN
    RETURN COALESCE(node ->> 'text', '');
  ELSIF kind = 'hardBreak' THEN
    RETURN E'\n';
  ELSIF kind IN ('paragraph', 'heading', 'codeBlock') THEN
    SELECT string_agg("_tiptap_plain_text"(child), '' ORDER BY i) INTO out
    FROM jsonb_array_elements(COALESCE(node -> 'content', '[]'::jsonb)) WITH ORDINALITY AS c(child, i);
    RETURN COALESCE(out, '');
  ELSE
    SELECT string_agg("_tiptap_plain_text"(child), E'\n' ORDER BY i) INTO out
    FROM jsonb_array_elements(COALESCE(node -> 'content', '[]'::jsonb)) WITH ORDINALITY AS c(child, i);
    IF kind = 'listItem' THEN
      RETURN '- ' || COALESCE(out, '');
    END IF;
    RETURN COALESCE(out, '');
  END IF;
END;
$$;

INSERT INTO "Note" ("id", "boardId", "title", "body", "sortOrder", "createdAt", "updatedAt")
SELECT
  gen_random_uuid(),
  c."boardId",
  CASE WHEN btrim(c.title) IN ('', 'Notes') THEN 'Band note' ELSE left(btrim(c.title), 200) END,
  left(btrim("_tiptap_plain_text"(c.content), E' \n'), 10000),
  1000,
  c."updatedAt",
  c."updatedAt"
FROM "CustomWidgetContent" c
WHERE jsonb_typeof(c.content) = 'object'
  AND btrim("_tiptap_plain_text"(c.content), E' \n-') <> '';

DROP FUNCTION "_tiptap_plain_text"(jsonb);
DROP TABLE "CustomWidgetContent";
