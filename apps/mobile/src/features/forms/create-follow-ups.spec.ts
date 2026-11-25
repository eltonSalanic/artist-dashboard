import { followUpFailureNotice, settleFollowUps } from './create-follow-ups';

describe('settleFollowUps', () => {
  it('runs them all and names only the ones that failed', async () => {
    const note = jest.fn().mockRejectedValue(new Error('offline'));
    const reminder = jest.fn().mockResolvedValue(undefined);
    const failed = await settleFollowUps([
      { kind: 'note', run: note },
      { kind: 'reminder', run: reminder },
    ]);
    expect(note).toHaveBeenCalled();
    expect(reminder).toHaveBeenCalled();
    expect(failed).toEqual(['note']);
  });

  it('is empty when there is nothing to do', async () => {
    await expect(settleFollowUps([])).resolves.toEqual([]);
  });
});

describe('followUpFailureNotice', () => {
  it('is null when everything saved', () => {
    expect(followUpFailureNotice('show', [])).toBeNull();
  });

  it('names the one part that did not save', () => {
    expect(followUpFailureNotice('show', ['note'])).toEqual({
      title: 'Show saved',
      message: "The note didn't save. Open the show to add it again.",
    });
  });

  it('names both', () => {
    expect(followUpFailureNotice('rehearsal', ['note', 'reminder'])?.message).toBe(
      "The note and your reminder didn't save. Open the rehearsal to add them again.",
    );
  });
});
