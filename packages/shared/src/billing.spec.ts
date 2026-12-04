import {
  BAND_WALL_LINKS,
  SUPPORT,
  extendSupporterUntil,
  isMonthlySupporter,
  isPro,
  isSupporterActive,
  isTipProduct,
  supportAmountOf,
  supporterKindOf,
  updateSupportSchema,
} from './billing';

const NOW = new Date('2026-10-29T12:00:00Z');
const LATER = '2026-11-29T12:00:00Z';
const EARLIER = '2026-09-29T12:00:00Z';
const DAY = 24 * 60 * 60 * 1000;

describe('isPro', () => {
  it('is false with no subscription', () => {
    expect(isPro(null, NOW)).toBe(false);
    expect(isPro(undefined, NOW)).toBe(false);
    expect(isPro({ status: null, currentPeriodEnd: null }, NOW)).toBe(false);
  });

  it('keeps access while active, in grace, or cancelled but paid up', () => {
    for (const status of ['ACTIVE', 'GRACE', 'CANCELLED'] as const) {
      expect(isPro({ status, currentPeriodEnd: LATER }, NOW)).toBe(true);
    }
  });

  it('drops access once expired, or after the period ends', () => {
    expect(isPro({ status: 'EXPIRED', currentPeriodEnd: LATER }, NOW)).toBe(false);
    expect(isPro({ status: 'ACTIVE', currentPeriodEnd: EARLIER }, NOW)).toBe(false);
  });

  it('treats a missing period end as a grant with no end', () => {
    expect(isPro({ status: 'ACTIVE', currentPeriodEnd: null }, NOW)).toBe(true);
  });
});

describe('SUPPORT', () => {
  // Must match the RevenueCat `support` offering and App Store Connect.
  it('matches the store products', () => {
    expect(SUPPORT.offering).toBe('support');
    expect(SUPPORT.entitlement).toBe('supporter');
    expect(SUPPORT.oneTime.map((a) => a.amount)).toEqual([3, 10, 20, 67, 69, 100]);
    expect(SUPPORT.oneTime[3]).toEqual({
      packageId: 'tip_67',
      productId: 'bandwall.tip.67',
      amount: 67,
    });
    expect(SUPPORT.monthly.map((a) => [a.packageId, a.productId])).toEqual([
      ['supporter_5', 'bandwall.supporter.5'],
      ['supporter_10', 'bandwall.supporter.10'],
      ['supporter_20', 'bandwall.supporter.20'],
      ['supporter_50', 'bandwall.supporter.50'],
    ]);
    expect(BAND_WALL_LINKS).toEqual({
      terms: 'https://bandwall.app/terms',
      privacy: 'https://bandwall.app/privacy',
    });
  });

  it('tells tips from subscriptions', () => {
    expect(isTipProduct('bandwall.tip.69')).toBe(true);
    expect(isTipProduct('bandwall.supporter.5')).toBe(false);
    expect(isTipProduct(null)).toBe(false);
  });
});

describe('extendSupporterUntil', () => {
  it('gives 30 days from the purchase with no time left', () => {
    expect(extendSupporterUntil(null, NOW).getTime()).toBe(NOW.getTime() + 30 * DAY);
  });

  it('stacks onto time still left', () => {
    const current = new Date(NOW.getTime() + 10 * DAY);
    expect(extendSupporterUntil(current, NOW).getTime()).toBe(NOW.getTime() + 40 * DAY);
  });

  it('starts again from the purchase when the time has run out', () => {
    expect(extendSupporterUntil(new Date(EARLIER), NOW).getTime()).toBe(
      NOW.getTime() + 30 * DAY,
    );
  });
});

describe('isSupporterActive', () => {
  it('counts tip time left', () => {
    expect(isSupporterActive({ supporterUntil: LATER, monthly: null }, NOW)).toBe(true);
    expect(isSupporterActive({ supporterUntil: EARLIER, monthly: null }, NOW)).toBe(false);
    expect(isSupporterActive(null, NOW)).toBe(false);
  });

  it('counts active monthly support, but never the retired band_wall subscription', () => {
    const monthly = { status: 'ACTIVE' as const, currentPeriodEnd: LATER };
    expect(
      isSupporterActive({ supporterUntil: null, monthly: { ...monthly, entitlement: 'supporter' } }, NOW),
    ).toBe(true);
    expect(isMonthlySupporter({ ...monthly, entitlement: 'band_wall' }, NOW)).toBe(false);
    expect(
      isMonthlySupporter({ status: 'EXPIRED', currentPeriodEnd: LATER, entitlement: 'supporter' }, NOW),
    ).toBe(false);
  });
});

describe('updateSupportSchema', () => {
  it('trims names and refuses an empty one', () => {
    expect(updateSupportSchema.parse({ thanksName: '  Sam  ' })).toEqual({ thanksName: 'Sam' });
    expect(updateSupportSchema.safeParse({ thanksName: '   ' }).success).toBe(false);
  });
});

describe('supportAmountOf', () => {
  it('reads the dollar tier from a tip or monthly product id', () => {
    expect(supportAmountOf('bandwall.tip.67')).toBe(67);
    expect(supportAmountOf('bandwall.supporter.5')).toBe(5);
  });

  it('is null for a product that is not ours', () => {
    expect(supportAmountOf('bandwall.pro.monthly')).toBeNull();
    expect(supportAmountOf('bandwall.tip.')).toBeNull();
  });
});

describe('supporterKindOf', () => {
  const monthly = { entitlement: 'supporter', status: 'ACTIVE' as const, currentPeriodEnd: LATER };

  it('is monthly while monthly support is active, even with tip time left', () => {
    expect(supporterKindOf({ supporterUntil: LATER, monthly }, NOW)).toBe('monthly');
  });

  it('is tip with only tip time left', () => {
    expect(supporterKindOf({ supporterUntil: LATER, monthly: null }, NOW)).toBe('tip');
  });

  it('is null once tip time and monthly support have both run out', () => {
    expect(
      supporterKindOf(
        { supporterUntil: EARLIER, monthly: { ...monthly, status: 'EXPIRED' } },
        NOW,
      ),
    ).toBeNull();
    expect(supporterKindOf(null, NOW)).toBeNull();
  });
});
