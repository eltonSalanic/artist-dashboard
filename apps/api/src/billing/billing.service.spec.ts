import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { BillingService } from './billing.service.js';
import type { RevenueCatEvent } from './revenuecat-event.js';

const USER = '00000000-0000-4000-8000-000000000001';
const OTHER_USER = '00000000-0000-4000-8000-000000000002';
const EXPIRES = Date.parse('2026-11-29T12:00:00Z');
const BOUGHT = Date.parse('2026-10-29T12:00:00Z');
const DAY = 86_400_000;

const event = (overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent => ({
  id: 'evt_1',
  type: 'INITIAL_PURCHASE',
  app_user_id: USER,
  original_app_user_id: USER,
  aliases: [USER],
  product_id: 'bandwall.supporter.10',
  entitlement_ids: ['supporter'],
  store: 'APP_STORE',
  environment: 'SANDBOX',
  expiration_at_ms: EXPIRES,
  purchased_at_ms: BOUGHT,
  ...overrides,
});

const tipEvent = (overrides: Partial<RevenueCatEvent> = {}) =>
  event({
    type: 'NON_RENEWING_PURCHASE',
    product_id: 'bandwall.tip.10',
    entitlement_ids: null,
    expiration_at_ms: null,
    transaction_id: 'txn_1',
    ...overrides,
  });

function setup(key?: string) {
  const prisma = {
    user: { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    billingWebhookEvent: { findUnique: vi.fn(), create: vi.fn() },
    userSubscription: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    supporter: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    supportTip: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    monthlySupportCharge: { upsert: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  };
  // The interactive transaction runs its callback against the same mocks.
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
    fn(prisma),
  );
  // Every uuid the tests use is a real person unless a test says otherwise.
  prisma.user.findMany.mockImplementation(
    ({ where }: { where: { id: { in: string[] } } }) =>
      where.id.in.map((id) => ({ id })),
  );
  const service = new BillingService(
    prisma as unknown as PrismaService,
    {
      get: (name: string) =>
        name === 'REVENUECAT_SECRET_API_KEY' ? key : undefined,
    } as unknown as ConfigService,
  );
  return { service, prisma };
}

type Prisma = ReturnType<typeof setup>['prisma'];
const upserted = (prisma: Prisma) =>
  (prisma.userSubscription.upsert.mock.calls as unknown[][])[0][0] as {
    where: { userId: string };
    create: Record<string, unknown>;
    update: Record<string, unknown>;
  };
/** Every value `supporter.upsert` wrote, merged in order. */
const supporterWrites = (prisma: Prisma) =>
  Object.assign(
    {},
    ...(prisma.supporter.upsert.mock.calls as { update: object }[][]).map(
      ([c]) => c.update,
    ),
  ) as Record<string, unknown>;

describe('BillingService monthly support', () => {
  it.each([
    ['INITIAL_PURCHASE', 'ACTIVE', true],
    ['RENEWAL', 'ACTIVE', true],
    ['UNCANCELLATION', 'ACTIVE', true],
    ['PRODUCT_CHANGE', 'ACTIVE', true],
    ['BILLING_ISSUE', 'GRACE', true],
    ['CANCELLATION', 'CANCELLED', false],
    ['EXPIRATION', 'EXPIRED', false],
  ])('%s writes status %s', async (type, status, willRenew) => {
    const { service, prisma } = setup();

    await expect(service.handleEvent(event({ type }))).resolves.toBe('applied');

    const call = upserted(prisma);
    expect(call.where).toEqual({ userId: USER });
    expect(call.update).toEqual({
      entitlement: 'supporter',
      status,
      store: 'APP_STORE',
      productId: 'bandwall.supporter.10',
      currentPeriodEnd: new Date(EXPIRES),
      willRenew,
      isTrial: false,
      revenueCatAppUserId: USER,
    });
  });

  it('stamps the supported dates when money changes hands', async () => {
    const { service, prisma } = setup();
    prisma.supporter.findUnique.mockResolvedValue(null);

    await service.handleEvent(event({ type: 'RENEWAL' }));

    expect(supporterWrites(prisma)).toEqual({
      firstSupportedAt: new Date(BOUGHT),
      lastSupportedAt: new Date(BOUGHT),
    });
  });

  it('keeps the first supported date on a later renewal', async () => {
    const { service, prisma } = setup();
    const first = new Date(BOUGHT - 60 * DAY);
    prisma.supporter.findUnique.mockResolvedValue({
      firstSupportedAt: first,
      lastSupportedAt: first,
    });

    await service.handleEvent(event({ type: 'RENEWAL' }));

    expect(supporterWrites(prisma)).toEqual({
      firstSupportedAt: first,
      lastSupportedAt: new Date(BOUGHT),
    });
  });

  it('takes a supporter product with no entitlement list as monthly support', async () => {
    const { service } = setup();
    await expect(
      service.handleEvent(event({ entitlement_ids: null })),
    ).resolves.toBe('applied');
  });

  it('records and ignores the retired band_wall subscription', async () => {
    const { service, prisma } = setup();

    await expect(
      service.handleEvent(
        event({
          entitlement_ids: ['band_wall'],
          product_id: 'bandwall.monthly',
        }),
      ),
    ).resolves.toBe('ignored');
    await expect(
      service.handleEvent(
        event({
          id: 'evt_2',
          entitlement_ids: null,
          product_id: 'bandwall.yearly',
        }),
      ),
    ).resolves.toBe('ignored');
    expect(prisma.billingWebhookEvent.create).toHaveBeenCalledTimes(2);
    expect(prisma.userSubscription.upsert).not.toHaveBeenCalled();
  });

  it('finds the person through an alias when the purchase began anonymous', async () => {
    const { service, prisma } = setup();
    const anonymous = '$RCAnonymousID:abc';

    await service.handleEvent(
      event({
        app_user_id: anonymous,
        original_app_user_id: anonymous,
        aliases: [anonymous, USER],
      }),
    );

    expect(upserted(prisma).where).toEqual({ userId: USER });
  });

  it('records but does not apply an event for an id that is no user', async () => {
    const { service, prisma } = setup();
    prisma.user.findMany.mockResolvedValue([]);

    await expect(service.handleEvent(event())).resolves.toBe('unknown_user');
    expect(prisma.billingWebhookEvent.create).toHaveBeenCalled();
    expect(prisma.userSubscription.upsert).not.toHaveBeenCalled();
  });

  it('moves monthly support to the receiving person on TRANSFER', async () => {
    const { service, prisma } = setup();
    prisma.userSubscription.findUnique.mockResolvedValue({
      entitlement: 'supporter',
      status: 'ACTIVE',
      store: 'APP_STORE',
      productId: 'bandwall.supporter.5',
      currentPeriodEnd: new Date(EXPIRES),
      willRenew: true,
      isTrial: false,
    });

    await expect(
      service.handleEvent(
        event({
          type: 'TRANSFER',
          transferred_from: [USER],
          transferred_to: [OTHER_USER],
        }),
      ),
    ).resolves.toBe('applied');

    expect(upserted(prisma).where).toEqual({ userId: OTHER_USER });
    expect(prisma.userSubscription.updateMany).toHaveBeenCalledWith({
      where: { userId: { in: [USER] } },
      data: { status: 'EXPIRED', willRenew: false },
    });
  });
});

describe('BillingService monthly charge history', () => {
  it.each(['INITIAL_PURCHASE', 'RENEWAL'])(
    'keeps a %s as one month paid, once per store transaction',
    async (type) => {
      const { service, prisma } = setup();
      await service.handleEvent(event({ type, transaction_id: 'txn_m1' }));
      expect(prisma.monthlySupportCharge.upsert).toHaveBeenCalledWith({
        where: { storeTransactionId: 'txn_m1' },
        create: {
          userId: USER,
          productId: 'bandwall.supporter.10',
          storeTransactionId: 'txn_m1',
          store: 'APP_STORE',
          chargedAt: new Date(BOUGHT),
        },
        update: {},
      });
    },
  );

  it.each(['CANCELLATION', 'UNCANCELLATION', 'BILLING_ISSUE', 'EXPIRATION'])(
    'keeps no charge for %s',
    async (type) => {
      const { service, prisma } = setup();
      await service.handleEvent(event({ type }));
      expect(prisma.monthlySupportCharge.upsert).not.toHaveBeenCalled();
    },
  );

  it('keeps no charge for a free trial', async () => {
    const { service, prisma } = setup();
    await service.handleEvent(event({ period_type: 'TRIAL' }));
    expect(prisma.monthlySupportCharge.upsert).not.toHaveBeenCalled();
  });
});

describe('BillingService.history', () => {
  it('merges tips and monthly charges, newest first, with their tiers', async () => {
    const { service, prisma } = setup();
    prisma.supportTip.findMany.mockResolvedValue([
      { productId: 'bandwall.tip.20', purchasedAt: new Date('2026-11-15T00:00:00Z') },
      { productId: 'bandwall.tip.3', purchasedAt: new Date('2026-09-01T00:00:00Z') },
    ]);
    prisma.monthlySupportCharge.findMany.mockResolvedValue([
      { productId: 'bandwall.supporter.5', chargedAt: new Date('2026-12-01T00:00:00Z') },
      { productId: 'bandwall.supporter.5', chargedAt: new Date('2026-11-01T00:00:00Z') },
    ]);

    await expect(service.history(USER)).resolves.toEqual([
      { kind: 'monthly', amount: 5, productId: 'bandwall.supporter.5', at: '2026-12-01T00:00:00.000Z' },
      { kind: 'oneTime', amount: 20, productId: 'bandwall.tip.20', at: '2026-11-15T00:00:00.000Z' },
      { kind: 'monthly', amount: 5, productId: 'bandwall.supporter.5', at: '2026-11-01T00:00:00.000Z' },
      { kind: 'oneTime', amount: 3, productId: 'bandwall.tip.3', at: '2026-09-01T00:00:00.000Z' },
    ]);
    expect(prisma.supportTip.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER } }),
    );
  });
});

describe('BillingService one-time tips', () => {
  it('gives 30 days of supporter for a tip', async () => {
    const { service, prisma } = setup();
    prisma.supportTip.findUnique.mockResolvedValue(null);
    prisma.supporter.findUnique.mockResolvedValue(null);

    await expect(service.handleEvent(tipEvent())).resolves.toBe('applied');

    expect(prisma.supportTip.create).toHaveBeenCalledWith({
      data: {
        userId: USER,
        productId: 'bandwall.tip.10',
        storeTransactionId: 'txn_1',
        store: 'APP_STORE',
        purchasedAt: new Date(BOUGHT),
      },
    });
    expect(supporterWrites(prisma).supporterUntil).toEqual(
      new Date(BOUGHT + 30 * DAY),
    );
    expect(prisma.userSubscription.upsert).not.toHaveBeenCalled();
  });

  it('stacks a new tip onto time still left', async () => {
    const { service, prisma } = setup();
    prisma.supportTip.findUnique.mockResolvedValue(null);
    prisma.supporter.findUnique.mockResolvedValue({
      supporterUntil: new Date(BOUGHT + 12 * DAY),
    });

    await service.handleEvent(tipEvent());

    expect(supporterWrites(prisma).supporterUntil).toEqual(
      new Date(BOUGHT + 42 * DAY),
    );
  });

  it('counts a tip once, even when the app confirmed it first', async () => {
    const { service, prisma } = setup();
    prisma.supportTip.findUnique.mockResolvedValue({ id: 'tip1' });

    await expect(service.handleEvent(tipEvent())).resolves.toBe('applied');
    expect(prisma.supportTip.create).not.toHaveBeenCalled();
    expect(prisma.supporter.upsert).not.toHaveBeenCalled();
  });

  it('ignores a one-time purchase that is not a tip', async () => {
    const { service, prisma } = setup();
    await expect(
      service.handleEvent(tipEvent({ product_id: 'something.else' })),
    ).resolves.toBe('ignored');
    expect(prisma.supportTip.create).not.toHaveBeenCalled();
  });
});

describe('BillingService webhook idempotency', () => {
  it('records the event id in the same transaction as the change', async () => {
    const { service, prisma } = setup();
    await service.handleEvent(event());
    expect(prisma.billingWebhookEvent.create).toHaveBeenCalledWith({
      data: { id: 'evt_1', type: 'INITIAL_PURCHASE', userId: USER },
    });
  });

  it('skips an event id it has already processed', async () => {
    const { service, prisma } = setup();
    prisma.billingWebhookEvent.findUnique.mockResolvedValue({ id: 'evt_1' });

    await expect(service.handleEvent(event())).resolves.toBe('duplicate');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('lets a failure through so the event is not recorded and RevenueCat retries', async () => {
    const { service, prisma } = setup();
    prisma.userSubscription.upsert.mockRejectedValue(new Error('db down'));
    await expect(service.handleEvent(event())).rejects.toThrow('db down');
  });
});

describe('BillingService.getMine', () => {
  it('reports a supporter from tip time left, and the intro flag', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({
      supportIntroSeenAt: new Date(),
    });
    prisma.supporter.findUnique.mockResolvedValue({
      supporterUntil: new Date(Date.now() + DAY),
      showOnThanks: true,
      thanksName: 'Sam',
      projectName: 'Neon Harbor',
      firstSupportedAt: null,
      lastSupportedAt: null,
    });
    prisma.userSubscription.findUnique.mockResolvedValue(null);

    await expect(service.getMine(USER)).resolves.toMatchObject({
      isSupporter: true,
      supporterKind: 'tip',
      monthly: null,
      showOnThanks: true,
      thanksName: 'Sam',
      projectName: 'Neon Harbor',
      introSeen: true,
    });
  });

  it('does not count the retired band_wall subscription as support', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({ supportIntroSeenAt: null });
    prisma.supporter.findUnique.mockResolvedValue(null);
    prisma.userSubscription.findUnique.mockResolvedValue({
      entitlement: 'band_wall',
      status: 'ACTIVE',
      currentPeriodEnd: null,
    });

    await expect(service.getMine(USER)).resolves.toMatchObject({
      isSupporter: false,
      supporterKind: null,
      monthly: null,
      introSeen: false,
    });
  });

  it('calls someone with monthly support a monthly supporter, tips or not', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({ supportIntroSeenAt: null });
    prisma.supporter.findUnique.mockResolvedValue({
      supporterUntil: new Date(Date.now() + DAY),
    });
    prisma.userSubscription.findUnique.mockResolvedValue({
      entitlement: 'supporter',
      status: 'ACTIVE',
      store: 'APP_STORE',
      productId: 'bandwall.supporter.5',
      currentPeriodEnd: new Date(Date.now() + DAY),
      willRenew: true,
    });

    await expect(service.getMine(USER)).resolves.toMatchObject({
      isSupporter: true,
      supporterKind: 'monthly',
    });
  });
});

describe('BillingService.thanks', () => {
  it('lists opted-in supporters alphabetically, marking monthly ones', async () => {
    const { service, prisma } = setup();
    prisma.supporter.findMany.mockResolvedValue([
      {
        thanksName: 'zed',
        projectName: null,
        user: { displayName: 'Zed', subscription: null },
      },
      {
        thanksName: null,
        projectName: ' Neon Harbor ',
        user: {
          displayName: 'Alex',
          subscription: {
            entitlement: 'supporter',
            status: 'ACTIVE',
            currentPeriodEnd: new Date(Date.now() + DAY),
          },
        },
      },
    ]);

    await expect(service.thanks()).resolves.toEqual([
      { name: 'Alex', project: 'Neon Harbor', monthly: true },
      { name: 'zed', project: null, monthly: false },
    ]);
    expect(prisma.supporter.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { showOnThanks: true, firstSupportedAt: { not: null } },
      }),
    );
  });
});

describe('BillingService.syncFromRevenueCat', () => {
  const realFetch = global.fetch;
  const fetchMock = vi.fn();

  const answers = (subscriber: object, ok = true) =>
    fetchMock.mockResolvedValue({
      ok,
      status: ok ? 200 : 500,
      json: () => Promise.resolve({ subscriber }),
    });
  const active = {
    entitlements: {
      supporter: {
        expires_date: new Date(Date.now() + DAY).toISOString(),
        product_identifier: 'bandwall.supporter.5',
      },
    },
    subscriptions: {
      'bandwall.supporter.5': { period_type: 'normal', store: 'app_store' },
    },
  };

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  function subject(key = 'sk_test') {
    const { service, prisma } = setup(key);
    prisma.userSubscription.findUnique.mockResolvedValue(null);
    prisma.supporter.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({ supportIntroSeenAt: null });
    return { service, prisma };
  }

  it('saves active monthly support the way the webhook does', async () => {
    answers(active);
    const { service, prisma } = subject();
    await service.syncFromRevenueCat(USER);

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      { headers: { Authorization: string } },
    ];
    expect(url).toContain(`/subscribers/${USER}`);
    expect(init.headers.Authorization).toBe('Bearer sk_test');
    expect(upserted(prisma).create).toMatchObject({
      entitlement: 'supporter',
      status: 'ACTIVE',
      store: 'APP_STORE',
      productId: 'bandwall.supporter.5',
      willRenew: true,
      revenueCatAppUserId: USER,
    });
  });

  it('keeps the latest monthly charge when RevenueCat names its transaction', async () => {
    answers({
      ...active,
      subscriptions: {
        'bandwall.supporter.5': {
          period_type: 'normal',
          store: 'app_store',
          purchase_date: '2026-12-01T10:00:00Z',
          store_transaction_id: 'txn_renewal',
        },
      },
    });
    const { service, prisma } = subject();
    await service.syncFromRevenueCat(USER);
    expect(prisma.monthlySupportCharge.upsert).toHaveBeenCalledWith({
      where: { storeTransactionId: 'txn_renewal' },
      create: {
        userId: USER,
        productId: 'bandwall.supporter.5',
        storeTransactionId: 'txn_renewal',
        store: 'APP_STORE',
        chargedAt: new Date('2026-12-01T10:00:00Z'),
      },
      update: {},
    });
  });

  it('keeps no charge when RevenueCat names no transaction', async () => {
    answers(active);
    const { service, prisma } = subject();
    await service.syncFromRevenueCat(USER);
    expect(prisma.monthlySupportCharge.upsert).not.toHaveBeenCalled();
  });

  it('counts tips it has not seen yet', async () => {
    answers({
      entitlements: {},
      subscriptions: {},
      non_subscriptions: {
        'bandwall.tip.3': [
          {
            id: 'rc1',
            purchase_date: new Date(BOUGHT).toISOString(),
            store: 'app_store',
            store_transaction_id: 'txn_9',
          },
        ],
      },
    });
    const { service, prisma } = subject();
    prisma.supportTip.findUnique.mockResolvedValue(null);

    await service.syncFromRevenueCat(USER);

    expect(prisma.supportTip.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        storeTransactionId: 'txn_9',
        productId: 'bandwall.tip.3',
      }),
    });
    expect(prisma.userSubscription.upsert).not.toHaveBeenCalled();
  });

  it('never takes support away', async () => {
    answers({ entitlements: {}, subscriptions: {} });
    const { service, prisma } = subject();
    await service.syncFromRevenueCat(USER);
    expect(prisma.userSubscription.upsert).not.toHaveBeenCalled();
  });

  it('answers as before with no key, without calling RevenueCat', async () => {
    const { service, prisma } = subject('');
    await expect(service.syncFromRevenueCat(USER)).resolves.toMatchObject({
      isSupporter: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.userSubscription.upsert).not.toHaveBeenCalled();
  });

  it('answers as before when RevenueCat fails', async () => {
    answers({}, false);
    const { service } = subject();
    await expect(service.syncFromRevenueCat(USER)).resolves.toMatchObject({
      isSupporter: false,
    });
  });
});
