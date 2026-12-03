import type { EditorBridge } from '@10play/tentap-editor';
import { FactTile } from '@/features/board/detail-tiles';
import type { WidgetInk } from '@/theme';
import { NoteEditorBox } from './note-editor';

/**
 * The first note on a new show, written on its form: the note editor (bold,
 * italic, lists, links) in a tile, like the venue tile's box grown to a
 * paragraph. The form owns the editor, so its toolbar can ride the keyboard.
 */
export function NoteTile({
  ink,
  label,
  editor,
}: {
  ink: WidgetInk;
  label: string;
  editor: EditorBridge;
}) {
  return (
    <FactTile ink={ink} label={label} value="" wide>
      <NoteEditorBox editor={editor} minHeight={120} />
    </FactTile>
  );
}
