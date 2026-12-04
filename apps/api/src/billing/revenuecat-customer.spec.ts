import { activeEntitlement, tipPurchases } from './revenuecat-customer.js';

const NOW = new Date('2026-10-30T12:00:00Z');

const body = (entitlement?: object, subscription?: object, extra = {}) => ({
  subscriber: {
    entitlements: entitlement ? { supporter: entitlement } : {},
    subscriptions: subscription
      ? { 'bandwall.supporter.10': subscription }
      : {},
    ...extra,
  },
});
const entitlement = {
  expires_date: '2026-11-30T12:00:00Z',
  product_identifier: 'bandwall.supporter.10',
};

describe('activeEntitlement', () => {
  it('reads active monthly support', () => {
    expect(
      activeEntitlement(
        body(entitlement, { period_type: 'normal', store: 'app_store' }),
        NOW,
      ),
    ).toEqual({
      productId: 'bandwall.supporter.10',
      store: 'APP_STORE',
      expiresAt: new Date('2026-11-30T12:00:00Z'),
      isTrial: false,
      cancelled: false,
      billingIssue: false,
      latestCharge: null,
    });
  });

  it('names the latest charge when RevenueCat gives its transaction', () => {
    expect(
      activeEntitlement(
        body(entitlement, {
          period_type: 'normal',
          store: 'app_store',
          purchase_date: '2026-10-30T12:00:00Z',
          store_transaction_id: 'txn_9',
        }),
        NOW,
      )?.latestCharge,
    ).toEqual({
      storeTransactionId: 'txn_9',
      chargedAt: new Date('2026-10-30T12:00:00Z'),
    });
  });

  it('is null for someone RevenueCat has never sold to', () => {
    expect(activeEntitlement(body(), NOW)).toBeNull();
  });

  it('ignores the retired band_wall entitlement', () => {
    expect(
      activeEntitlement(
        {
          subscriber: {
            entitlements: { band_wall: entitlement },
            subscriptions: {},
          },
        },
        NOW,
      ),
    ).toBeNull();
  });

  it('is null once the entitlement has run out', () => {
    expect(
      activeEntitlement(
        body({ ...entitlement, expires_date: '2026-10-01T00:00:00Z' }),
        NOW,
      ),
    ).toBeNull();
  });

  it('reads cancellation and billing issues', () => {
    const active = activeEntitlement(
      body(entitlement, {
        unsubscribe_detected_at: '2026-10-20T00:00:00Z',
        billing_issues_detected_at: '2026-10-21T00:00:00Z',
      }),
      NOW,
    );
    expect(active).toMatchObject({ cancelled: true, billingIssue: true });
  });
});

describe('tipPurchases', () => {
  it('lists tips oldest first, keyed by the store transaction', () => {
    const tips = tipPurchases(
      body(undefined, undefined, {
        non_subscriptions: {
          'bandwall.tip.10': [
            {
              id: 'rc2',
              purchase_date: '2026-10-20T00:00:00Z',
              store: 'app_store',
              store_transaction_id: 't2',
            },
          ],
          'bandwall.tip.3': [
            {
              id: 'rc1',
              purchase_date: '2026-10-01T00:00:00Z',
              store: 'app_store',
            },
          ],
          'something.else': [
            { id: 'x', purchase_date: '2026-10-05T00:00:00Z' },
          ],
        },
      }),
    );
    expect(tips).toEqual([
      {
        productId: 'bandwall.tip.3',
        storeTransactionId: 'rc1',
        store: 'APP_STORE',
        purchasedAt: new Date('2026-10-01T00:00:00Z'),
      },
      {
        productId: 'bandwall.tip.10',
        storeTransactionId: 't2',
        store: 'APP_STORE',
        purchasedAt: new Date('2026-10-20T00:00:00Z'),
      },
    ]);
  });

  it('is empty with no one-time purchases', () => {
    expect(tipPurchases(body())).toEqual([]);
  });
});
