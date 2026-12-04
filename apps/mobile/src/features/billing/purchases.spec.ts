import { buySupport, optionsFrom, restoreSupport, supportOptions } from './purchases';

const getOfferings = jest.fn();
const purchasePackage = jest.fn();
const restorePurchases = jest.fn();

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    getAppUserID: jest.fn(async () => 'user-1'),
    getOfferings: (...args: unknown[]) => getOfferings(...args),
    purchasePackage: (...args: unknown[]) => purchasePackage(...args),
    restorePurchases: (...args: unknown[]) => restorePurchases(...args),
  },
  PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: '1' },
}));
jest.mock('react-native-purchases-ui', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/env', () => ({ env: { revenueCatKey: 'test_key' } }), { virtual: true });

const pkg = (identifier: string, productId: string, priceString: string) => ({
  identifier,
  product: { identifier: productId, priceString },
});

describe('supportOptions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the support offering by its identifier, not the current one', async () => {
    getOfferings.mockResolvedValue({
      current: { availablePackages: [pkg('tip_3', 'wrong', '$0.99')] },
      all: {
        support: {
          availablePackages: [
            pkg('tip_3', 'bandwall.tip.3', '$2.99'),
            pkg('supporter_5', 'bandwall.supporter.5', '$4.99'),
          ],
        },
      },
    });
    const options = await supportOptions('user-1');
    expect(options.oneTime[0]).toMatchObject({ amount: 3, price: '$2.99' });
    expect(options.monthly[0]).toMatchObject({ amount: 5, price: '$4.99' });
  });

  it('falls back to the plain amounts when the offering is missing', () => {
    const options = optionsFrom(null);
    expect(options.oneTime.map((o) => o.price)).toEqual(['$3', '$10', '$20', '$67', '$69', '$100']);
    expect(options.monthly.every((o) => o.pkg === null)).toBe(true);
  });

  it('matches a package by product id when its package id differs', () => {
    const options = optionsFrom({
      availablePackages: [pkg('custom', 'bandwall.tip.69', '$68.99')],
    } as never);
    expect(options.oneTime[4]).toMatchObject({ amount: 69, price: '$68.99' });
  });
});

describe('buySupport', () => {
  it('treats backing out of the store sheet as cancelled, not an error', async () => {
    purchasePackage.mockRejectedValue({ code: '1' });
    await expect(buySupport('user-1', {} as never)).resolves.toBe('cancelled');
  });

  it('passes other failures on', async () => {
    purchasePackage.mockRejectedValue({ code: '2', message: 'network' });
    await expect(buySupport('user-1', {} as never)).rejects.toMatchObject({ code: '2' });
  });
});

describe('restoreSupport', () => {
  it('finds monthly support or a tip', async () => {
    restorePurchases.mockResolvedValue({
      entitlements: { active: {} },
      nonSubscriptionTransactions: [{ productIdentifier: 'bandwall.tip.3' }],
    });
    await expect(restoreSupport('user-1')).resolves.toBe(true);
    restorePurchases.mockResolvedValue({ entitlements: { active: {} }, nonSubscriptionTransactions: [] });
    await expect(restoreSupport('user-1')).resolves.toBe(false);
  });
});
