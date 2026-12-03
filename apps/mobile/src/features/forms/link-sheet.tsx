import { useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { noteLinkUrl } from '@artist/shared';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import type { TextInput } from '@/components/text-input';
import { PosterText } from '@/components/poster-text';
import { HeaderText } from '@/features/forms/form-screen';
import { face, spacing, useTokens } from '@/theme';

/**
 * Puts a link on some words of a note, or changes or removes the one that is
 * there. A page sheet like the file name sheet: an alert with a field is
 * iOS-only. Callers mount it per link, so the field starts from that address.
 */
export function LinkSheet({
  words,
  url: initialUrl = '',
  onSave,
  onRemove,
  onCancel,
}: {
  /** The words the link goes on, shown so you can see what you selected. */
  words: string;
  /** The address already on them, when editing. */
  url?: string;
  /** The address as typed, checked: https is added when it has no scheme. */
  onSave: (url: string) => void;
  /** Only when editing: takes the link off and keeps the words. */
  onRemove?: () => void;
  onCancel: () => void;
}) {
  const tokens = useTokens();
  const [draft, setDraft] = useState(initialUrl);
  const field = useRef<TextInput>(null);
  const [tried, setTried] = useState(false);
  const url = noteLinkUrl(draft);
  const submit = () => {
    setTried(true);
    if (url) onSave(url);
  };

  return (
    // Focused once the sheet is up: `autoFocus` fires while the note field's
    // keyboard is still going down, and the sheet then opens without one.
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onCancel}
      onShow={() => field.current?.focus()}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: tokens.background,
          padding: spacing.md,
          gap: spacing.lg,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 44,
          }}
        >
          <HeaderText title="Cancel" onPress={onCancel} />
          <PosterText
            variant="rowTitle"
            color={tokens.foreground}
            style={{ fontFamily: face.bold }}
          >
            {onRemove ? 'Edit link' : 'Add link'}
          </PosterText>
          <HeaderText title="Save" bold disabled={draft.trim() === ''} onPress={submit} />
        </View>

        {words.trim() !== '' && (
          <View style={{ gap: spacing.xs }}>
            <PosterText variant="label" color={tokens.mutedForeground}>
              TEXT
            </PosterText>
            <PosterText variant="paragraph" color={tokens.foreground} numberOfLines={3}>
              {words}
            </PosterText>
          </View>
        )}

        <TextField
          label="Link"
          ref={field}
          doneBar={false}
          placeholder="Paste or type an address"
          value={draft}
          onChangeText={setDraft}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          textContentType="URL"
          returnKeyType="done"
          onSubmitEditing={submit}
          maxLength={2048}
          error={tried && !url ? 'Enter a web address, like example.com' : null}
        />
        {onRemove && (
          <Button title="Remove link" variant="destructive" size="sm" onPress={onRemove} />
        )}
      </View>
    </Modal>
  );
}
