import { configureApiClient, resetApiClient } from '../client';
import { addNote } from './use-notes';

describe('addNote', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    resetApiClient();
    global.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'n1' }) });
    configureApiClient({
      baseUrl: 'https://api.test',
      getAccessToken: async () => 'tok',
      notify: { error: jest.fn(), success: jest.fn() },
    });
  });

  it('posts the note with the item it hangs off', async () => {
    await addNote('b1', {
      kind: 'EVENT',
      parentId: 'e1',
      title: 'Notes',
      body: 'Load-in round the back',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/boards/b1/notes');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      kind: 'EVENT',
      parentId: 'e1',
      title: 'Notes',
      body: 'Load-in round the back',
    });
  });
});
