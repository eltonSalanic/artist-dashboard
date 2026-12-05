import { ExpoPushTransport, collapseIdFor } from './expo.push-transport.js';
import type { OutgoingPush } from './push-transport.js';

/** The shape our transport actually passes to fetch. */
interface SentRequest {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}

describe('ExpoPushTransport', () => {
  const fetchMock =
    vi.fn<(...args: [string, SentRequest]) => Promise<unknown>>();
  const transport = new ExpoPushTransport();

  /** The nth request, with its JSON body already parsed. */
  const sent = (index = 0) => {
    const [url, init] = fetchMock.mock.calls[index];
    return {
      url,
      headers: init.headers,
      body: JSON.parse(init.body) as Record<string, unknown>[],
    };
  };

  const push = {
    tokens: ['tok-a', 'tok-b'],
    title: 'Dana mentioned you',
    body: 'can you check the mix?',
    idempotencyKey: 'mention:c1:u1',
  };

  /** One push sent alone: its outcome. */
  const send = async (one: OutgoingPush, via = transport) =>
    (await via.sendBatch([one]))[0];

  const ok = (tickets: unknown[]) => ({
    ok: true,
    json: () => Promise.resolve({ data: tickets }),
  });

  beforeEach(() => {
    vi.clearAllMocks();
    // The mock is typed to what this transport actually sends, which is
    // narrower than fetch's overloads — hence the cast at the boundary rather
    // than an `any` mock that would lose the typing inside every assertion.
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  // The dispatcher requeues a row left SENDING for five minutes, so a hung
  // request must give up long before then or the push could go out twice.
  it('gives every request a timeout', async () => {
    fetchMock.mockResolvedValue(ok([{ status: 'ok' }, { status: 'ok' }]));

    await send(push);

    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('sends one message per device in one request, collapsing on the dedupe key', async () => {
    fetchMock.mockResolvedValue(ok([{ status: 'ok' }, { status: 'ok' }]));

    await expect(send(push)).resolves.toEqual({
      invalidTokens: [],
      tickets: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sent().url).toBe('https://exp.host/--/api/v2/push/send');
    expect(sent().body).toHaveLength(2);
    expect(sent().body.map((m) => m.to)).toEqual(['tok-a', 'tok-b']);
    expect(sent().body[0]).toMatchObject({
      title: 'Dana mentioned you',
      body: 'can you check the mix?',
      collapseId: collapseIdFor('mention:c1:u1'),
    });
  });

  // The point of batching: many people's pushes, one request.
  it('sends a batch of pushes in one request, outcomes in order', async () => {
    fetchMock.mockResolvedValue(
      ok([
        { status: 'ok', id: 'T1' },
        { status: 'ok', id: 'T2' },
        { status: 'ok', id: 'T3' },
      ]),
    );

    const outcomes = await transport.sendBatch([
      push,
      { ...push, tokens: ['tok-c'], title: 'Load in at 4' },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sent().body.map((m) => m.title)).toEqual([
      'Dana mentioned you',
      'Dana mentioned you',
      'Load in at 4',
    ]);
    expect(outcomes).toEqual([
      {
        invalidTokens: [],
        tickets: [
          { id: 'T1', token: 'tok-a' },
          { id: 'T2', token: 'tok-b' },
        ],
      },
      { invalidTokens: [], tickets: [{ id: 'T3', token: 'tok-c' }] },
    ]);
  });

  // Apple rejects a collapse id over 64 bytes, and Expo's ticket hides it.
  it('keeps the collapseId within APNs 64-byte limit, and stable', () => {
    const reminderKey =
      'reminder:85e21fce-6749-40c3-9948-69439aaca758:1792262340000:bc656953-0de2-448d-9d4a-5568afcba1bc';
    expect(Buffer.byteLength(collapseIdFor(reminderKey))).toBeLessThanOrEqual(
      64,
    );
    expect(collapseIdFor(reminderKey)).toBe(collapseIdFor(reminderKey));
    expect(collapseIdFor(reminderKey)).not.toBe(collapseIdFor('mention:c1:u1'));
  });

  // DeviceNotRegistered is permanent — the dispatcher deletes these rather
  // than retrying them forever.
  it('reports DeviceNotRegistered tokens as invalid', async () => {
    fetchMock.mockResolvedValue(
      ok([
        { status: 'ok', id: 'T1' },
        {
          status: 'error',
          message: 'not registered',
          details: { error: 'DeviceNotRegistered', expoPushToken: 'tok-b' },
        },
      ]),
    );

    await expect(send(push)).resolves.toEqual({
      invalidTokens: ['tok-b'],
      tickets: [{ id: 'T1', token: 'tok-a' }],
    });
  });

  // Anything else is a transient provider problem; keeping the token means the
  // next notification still tries that device.
  it('does not invalidate a token for a non-registration error', async () => {
    fetchMock.mockResolvedValue(
      ok([
        { status: 'ok' },
        {
          status: 'error',
          message: 'too big',
          details: { error: 'MessageTooBig', expoPushToken: 'tok-b' },
        },
      ]),
    );

    expect((await send(push)).invalidTokens).toEqual([]);
  });

  // Tickets come back positionally, so a ticket with no echoed token still has
  // to be attributable to the right device.
  it('falls back to position when a ticket omits the token', async () => {
    fetchMock.mockResolvedValue(
      ok([
        { status: 'ok' },
        { status: 'error', details: { error: 'DeviceNotRegistered' } },
      ]),
    );

    expect((await send(push)).invalidTokens).toEqual(['tok-b']);
  });

  // Reported on the push, not thrown, so the dispatcher retries only the
  // pushes that request carried.
  it('reports a non-2xx as an error on the push', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
    });

    expect((await send(push)).error).toMatch(/503/);
  });

  it('reports a request that never answers as an error on the push', async () => {
    fetchMock.mockRejectedValue(new Error('The operation was aborted'));

    expect((await send(push)).error).toMatch(/aborted/);
  });

  it('chunks beyond 100 messages into separate requests', async () => {
    fetchMock.mockResolvedValue(ok([]));
    const tokens = Array.from({ length: 150 }, (_, i) => `tok-${i}`);

    await send({ ...push, tokens });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sent(0).body).toHaveLength(100);
    expect(sent(1).body).toHaveLength(50);
  });

  // A failed request fails whole pushes, so a retry never re-buzzes a device
  // that got the first attempt.
  it('keeps each push in one request rather than splitting it', async () => {
    fetchMock.mockResolvedValue(ok([]));
    const sixty = (prefix: string) =>
      Array.from({ length: 60 }, (_, i) => `${prefix}-${i}`);

    await transport.sendBatch([
      { ...push, tokens: sixty('a') },
      { ...push, tokens: sixty('b') },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sent(0).body).toHaveLength(60);
    expect(sent(1).body).toHaveLength(60);
  });

  it('fails only the pushes in the request that failed', async () => {
    const sixty = (prefix: string) =>
      Array.from({ length: 60 }, (_, i) => `${prefix}-${i}`);
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
      })
      .mockResolvedValueOnce(ok([]));

    const [first, second] = await transport.sendBatch([
      { ...push, tokens: sixty('a') },
      { ...push, tokens: sixty('b') },
    ]);

    expect(first.error).toMatch(/429/);
    expect(second.error).toBeUndefined();
  });

  it('omits the Authorization header when no access token is configured', async () => {
    fetchMock.mockResolvedValue(ok([]));
    await send(push);
    expect(sent().headers).not.toHaveProperty('Authorization');

    fetchMock.mockResolvedValue(ok([]));
    await send(push, new ExpoPushTransport('secret-tok'));
    expect(sent(1).headers).toMatchObject({
      Authorization: 'Bearer secret-tok',
    });
  });

  // A 200 carrying a top-level `errors` array is a rejected request, not a
  // clean send. Treated as success it would stamp the row SENT and lose the
  // notification with no retry and no log.
  it('fails the push when a 200 carries a top-level errors array', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS' }],
        }),
    });

    expect((await send(push)).error).toMatch(/PUSH_TOO_MANY_EXPERIENCE_IDS/);
  });

  it('fails the push when a 200 carries no ticket array at all', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
    expect((await send(push)).error).toMatch(/no ticket array/);
  });

  /**
   * Position is only meaningful when the counts line up. A short array with a
   * positional fallback would blame the wrong device — deleting a live token
   * and keeping the dead one.
   */
  it('does not guess a token when the ticket count does not match', async () => {
    fetchMock.mockResolvedValue(
      ok([{ status: 'error', details: { error: 'DeviceNotRegistered' } }]),
    );

    expect((await send(push)).invalidTokens).toEqual([]);
  });

  // An echoed token is authoritative even when the counts disagree.
  it('still trusts an echoed token when counts do not match', async () => {
    fetchMock.mockResolvedValue(
      ok([
        {
          status: 'error',
          details: { error: 'DeviceNotRegistered', expoPushToken: 'tok-b' },
        },
      ]),
    );

    expect((await send(push)).invalidTokens).toEqual(['tok-b']);
  });

  describe('receipts', () => {
    const receipts = (data: unknown) => ({
      ok: true,
      json: () => Promise.resolve({ data }),
    });

    it('asks for receipts by ticket id', async () => {
      fetchMock.mockResolvedValue(
        receipts({
          T1: { status: 'ok' },
          T2: {
            status: 'error',
            message: 'gone',
            details: { error: 'DeviceNotRegistered' },
          },
        }),
      );

      const result = await transport.getReceipts(['T1', 'T2', 'T3']);

      expect(sent().url).toBe('https://exp.host/--/api/v2/push/getReceipts');
      expect(sent().body).toEqual({ ids: ['T1', 'T2', 'T3'] });
      expect(result.get('T1')).toEqual({
        status: 'ok',
        error: undefined,
        message: undefined,
      });
      expect(result.get('T2')?.error).toBe('DeviceNotRegistered');
      // No receipt yet: absent, not an error.
      expect(result.has('T3')).toBe(false);
    });

    it('asks for at most 300 ids a request', async () => {
      fetchMock.mockResolvedValue(receipts({}));
      const ids = Array.from({ length: 650 }, (_, i) => `T${i}`);

      await transport.getReceipts(ids);

      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect((sent(2).body as unknown as { ids: string[] }).ids).toHaveLength(
        50,
      );
    });

    // Thrown, so the job leaves the tickets for its next run.
    it('throws when the request fails', async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      await expect(transport.getReceipts(['T1'])).rejects.toThrow(/500/);
    });
  });
});
