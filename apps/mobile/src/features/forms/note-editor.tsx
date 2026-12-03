import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  BoldBridge,
  BulletListBridge,
  CoreBridge,
  HistoryBridge,
  ItalicBridge,
  LinkBridge,
  ListItemBridge,
  OrderedListBridge,
  PlaceholderBridge,
  RichText,
  useBridgeState,
  useEditorBridge,
  useKeyboard,
  useKeyboardAccessory,
  useScrollToCaret,
  type EditorBridge,
} from '@10play/tentap-editor';
import { docToNote, noteToDoc, type NoteDocNode } from '@artist/shared';
import { FieldLabel } from '@/components/field-label';
import { PosterText } from '@/components/poster-text';
import { posterRadius, spacing, useThemeColors, useTokens } from '@/theme';
import { useFormScroller } from './form-screen';
import { LinkSheet } from './link-sheet';

/**
 * The rich editor for a note's text: TenTap, which runs TipTap in a webview
 * (the one webview in the app; a native rich text field doesn't exist in
 * React Native). Only bold, italic, bullet and numbered lists and links are
 * switched on, so pasted headings or colours come in as plain text, and every
 * change is written back as the note's Markdown (`docToNote`).
 */
export function useNoteEditor(
  initialBody: string,
  onChangeBody: (body: string) => void,
  placeholder = 'Write something…',
) {
  // Answers can come back out of order; only the newest change counts.
  const latest = useRef(0);
  const editor = useEditorBridge({
    bridgeExtensions: [
      CoreBridge,
      BoldBridge,
      ItalicBridge,
      BulletListBridge,
      OrderedListBridge,
      ListItemBridge,
      LinkBridge,
      HistoryBridge,
      PlaceholderBridge.configureExtension({ placeholder }),
    ],
    initialContent: noteToDoc(initialBody) as object,
    dynamicHeight: true,
    avoidIosKeyboard: true,
    theme: { webview: { backgroundColor: 'transparent' } },
    onChange: () => {
      const ask = ++latest.current;
      void editor.getJSON().then((doc) => {
        if (ask === latest.current) onChangeBody(docToNote(doc as NoteDocNode));
      });
    },
  });
  return editor;
}

/**
 * Room under the last line, inside the editor. A new line has to fit in the
 * webview before the webview grows to it: without the room, iOS scrolled the
 * webview's content up a line and back down on every return, which jittered.
 */
const LINE_ROOM = 32;

/** The page's colours and Figtree's sizes, in the editor's own CSS. */
function useEditorCss(editor: EditorBridge) {
  const tokens = useTokens();
  const colors = useThemeColors();
  const { isReady } = useBridgeState(editor);
  const css = `
    * { font-family: -apple-system, system-ui, sans-serif; -webkit-text-size-adjust: none; }
    html, body { background: transparent; margin: 0; padding: 0; }
    .ProseMirror { color: ${tokens.foreground}; font-size: 16px; line-height: 21px; padding: 0 0 ${LINE_ROOM}px; caret-color: ${colors.primary}; }
    .ProseMirror p { margin: 0; }
    .ProseMirror ul, .ProseMirror ol { margin: 0; padding-left: 22px; }
    .ProseMirror li > p { margin: 0; }
    .ProseMirror a { color: ${colors.primary}; text-decoration: underline; }
    .ProseMirror p.is-editor-empty:first-child::before {
      content: attr(data-placeholder); color: ${tokens.mutedForeground};
      float: left; height: 0; pointer-events: none;
    }
  `;
  useEffect(() => {
    if (isReady) editor.injectCSS(css, 'note-theme');
  }, [editor, css, isReady]);
}

/**
 * The box the editor sits in, styled as the form's other text fields. A tap
 * in the empty space below a short note puts the caret at the end.
 */
export function NoteEditorBox({
  editor,
  minHeight = 200,
}: {
  editor: EditorBridge;
  minHeight?: number;
}) {
  const tokens = useTokens();
  const scroller = useFormScroller();
  const fallback = useRef(null);
  useScrollToCaret(editor, scroller ?? fallback);
  useEditorCss(editor);

  // Only the empty space under the text puts the caret at the end. Wrapping
  // the editor itself in the pressable sent every tap there too, after the
  // webview had placed the caret where the finger was, so it jumped back.
  return (
    <View
      style={{
        minHeight,
        backgroundColor: tokens.muted,
        borderRadius: posterRadius.block,
        borderCurve: 'continuous',
        paddingHorizontal: spacing.md,
        paddingTop: spacing.sm + 5,
      }}
    >
      <RichText editor={editor} style={{ backgroundColor: 'transparent' }} />
      <Pressable
        accessible={false}
        onPress={() => editor.focus('end')}
        style={{ flexGrow: 1 }}
      />
    </View>
  );
}

/** The editor's box with a field label above it. */
export function NoteEditorField({ editor, label }: { editor: EditorBridge; label: string }) {
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <FieldLabel>{label}</FieldLabel>
      <NoteEditorBox editor={editor} />
    </View>
  );
}

/**
 * The toolbar's link button and the sheet it opens: the link on the selected
 * words, or the one under the caret, to add, change or take off. The
 * selection is kept so the link lands on it even though the sheet took focus
 * from the editor. Render `sheet` anywhere in the form.
 */
export function useNoteLinkSheet(editor: EditorBridge) {
  const [linking, setLinking] = useState<{
    words: string;
    url?: string;
    from: number;
    to: number;
  } | null>(null);
  const openLink = async () => {
    const state = editor.getEditorState();
    const words = await editor.getSelectedText();
    setLinking({ words, url: state.activeLink, ...state.selection });
  };
  const putLink = (url: string) => {
    if (!linking) return;
    editor.setSelection(linking.from, linking.to);
    editor.setLink(url);
    setLinking(null);
  };
  const sheet = linking ? (
    <LinkSheet
      words={linking.words}
      url={linking.url}
      onCancel={() => {
        setLinking(null);
        editor.focus();
      }}
      onSave={putLink}
      onRemove={linking.url ? () => putLink('') : undefined}
    />
  ) : null;
  return { openLink: () => void openLink(), sheet };
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function ToolButton({
  icon,
  label,
  active,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 40,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
        backgroundColor: active ? colors.muted : 'transparent',
        opacity: disabled ? 0.35 : pressed ? 0.5 : 1,
      })}
    >
      <MaterialCommunityIcons
        name={icon}
        size={22}
        color={active ? colors.primary : colors.foreground}
      />
    </Pressable>
  );
}

/**
 * Bold, italic, the two lists, indent and the link button, on the keyboard
 * while the note is being typed in, laid out like the app's Done bar. The link
 * button asks the form for the address (`onLink`), which opens the link sheet.
 */
export function NoteToolbar({ editor, onLink }: { editor: EditorBridge; onLink: () => void }) {
  const colors = useThemeColors();
  const state = useBridgeState(editor);
  const { isKeyboardUp, keyboardHeight } = useKeyboard();
  // Shown while the note has focus, so a hardware keyboard gets it too.
  const shown = state.isFocused;
  const accessory = useKeyboardAccessory(shown);
  if (!shown) return null;

  const inList = state.isBulletListActive || state.isOrderedListActive;
  const bar: ReactNode = (
    <View
      onLayout={accessory.onLayout}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        gap: 2,
      }}
    >
      <ToolButton
        icon="format-bold"
        label="Bold"
        active={state.isBoldActive}
        onPress={editor.toggleBold}
      />
      <ToolButton
        icon="format-italic"
        label="Italic"
        active={state.isItalicActive}
        onPress={editor.toggleItalic}
      />
      <ToolButton
        icon="format-list-bulleted"
        label="Bulleted list"
        active={state.isBulletListActive}
        onPress={editor.toggleBulletList}
      />
      <ToolButton
        icon="format-list-numbered"
        label="Numbered list"
        active={state.isOrderedListActive}
        onPress={editor.toggleOrderedList}
      />
      {inList && (
        <>
          <ToolButton
            icon="format-indent-decrease"
            label="Outdent"
            disabled={!state.canLift}
            onPress={editor.lift}
          />
          <ToolButton
            icon="format-indent-increase"
            label="Indent"
            disabled={!state.canSink}
            onPress={editor.sink}
          />
        </>
      )}
      <ToolButton
        icon="link-variant"
        label={state.isLinkActive ? 'Edit link' : 'Link selected text'}
        active={state.isLinkActive}
        disabled={!state.isLinkActive && !state.canSetLink}
        onPress={onLink}
      />
      <View style={{ flex: 1 }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hide keyboard"
        onPress={() => editor.blur()}
        hitSlop={spacing.xs}
        style={({ pressed }) => ({
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.sm,
          opacity: pressed ? 0.5 : 1,
        })}
      >
        <PosterText variant="caption" color={colors.foreground}>
          Done
        </PosterText>
      </Pressable>
    </View>
  );

  // On iOS the form's sheet reaches the bottom of the screen and doesn't move
  // for the keyboard, so the bar sits the keyboard's height up from it. On
  // Android the form already pads itself above the keyboard.
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: process.env.EXPO_OS === 'ios' ? keyboardHeight : 0,
      }}
    >
      {bar}
    </View>
  );
}
