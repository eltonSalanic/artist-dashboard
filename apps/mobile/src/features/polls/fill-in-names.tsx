import { Pressable, View } from 'react-native';
import { POLL_MAX_FILL_INS } from '@artist/shared';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { TextField } from '@/components/text-field';
import { posterRadius, spacing, useTokens } from '@/theme';
import { withPending } from './fill-in-list';

/**
 * The people outside the band a new poll asks. Only their names go in here:
 * once the poll is up, its screen has a Send link button for each.
 */
export function FillInNames({
  names,
  onChange,
  draft,
  onChangeDraft,
}: {
  names: string[];
  onChange: (names: string[]) => void;
  draft: string;
  onChangeDraft: (draft: string) => void;
}) {
  const tokens = useTokens();
  const full = names.length >= POLL_MAX_FILL_INS;
  const add = () => {
    onChange(withPending(names, draft));
    onChangeDraft('');
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label="Invite Others"
        hint="Find availability for people who aren’t in your Band Wall by sending them a link to answer in. Enter their name and invite them on the next page. No app download required."
        placeholder={full ? `Up to ${POLL_MAX_FILL_INS} fill-ins` : 'Their name'}
        value={draft}
        onChangeText={onChangeDraft}
        editable={!full}
        maxLength={60}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={add}
      />
      {draft.trim() !== '' ? (
        <Button
          title={`Add ${draft.trim()}`}
          variant="secondary"
          size="sm"
          style={{ alignSelf: 'flex-start' }}
          onPress={add}
        />
      ) : null}
      {names.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {names.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${name}`}
              hitSlop={4}
              onPress={() => onChange(names.filter((n) => n !== name))}
              style={({ pressed }) => ({
                minHeight: 36,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xs,
                paddingLeft: spacing.md - 2,
                paddingRight: spacing.sm + 2,
                borderRadius: posterRadius.chip,
                borderCurve: 'continuous',
                backgroundColor: tokens.foreground,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <PosterText variant="chip" numberOfLines={1} color={tokens.background} style={{ flexShrink: 1 }}>
                {name}
              </PosterText>
              <Icon name={{ sf: 'xmark', md: 'close' }} size={12} color={tokens.background} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
