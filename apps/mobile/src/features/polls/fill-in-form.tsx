import { useRef, useState } from 'react';
import { useAddFillIn, usePermissions, usePoll } from '@artist/api-client';
import { PosterText } from '@/components/poster-text';
import { TextField } from '@/components/text-field';
import type { TextInput } from '@/components/text-input';
import { FormGate } from '@/features/forms/form-gate';
import { FormScreen } from '@/features/forms/form-screen';
import { useRequiredFields } from '@/features/forms/required-fields';
import { useTokens } from '@/theme';

/** Asking someone outside the band on a poll that is already up. */
export function FillInForm({ boardId, pollId }: { boardId: string; pollId: string }) {
  const { can } = usePermissions();
  const poll = usePoll(boardId, pollId);
  return (
    <FormGate
      allowed={can('poll.manage') && !poll.data?.closedAt}
      pending={poll.isPending}
      missing={!poll.data}
      what="poll"
    >
      <FillInFields boardId={boardId} pollId={pollId} />
    </FormGate>
  );
}

function FillInFields({ boardId, pollId }: { boardId: string; pollId: string }) {
  const tokens = useTokens();
  const add = useAddFillIn(boardId);
  const [name, setName] = useState('');
  const input = useRef<TextInput>(null);
  const required = useRequiredFields([
    { name: 'name', ref: input, missing: name.trim() === '', message: 'Add their name' },
  ]);
  return (
    <FormScreen
      title="Add a fill-in"
      dirty={name !== ''}
      canSave
      required={required}
      saving={add.isPending}
      onSave={() => add.mutateAsync({ pollId, name: name.trim() })}
    >
      <TextField
        label="Name"
        ref={input}
        required
        autoFocus
        maxLength={60}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        placeholder="Their name"
        value={name}
        onChangeText={setName}
        editable={!add.isPending}
        error={required.error('name')}
      />
      <PosterText variant="cardMeta" color={tokens.mutedForeground}>
        They don’t join the band or need the app. Once they’re on the poll, tap Send link to text
        them where to answer.
      </PosterText>
    </FormScreen>
  );
}
