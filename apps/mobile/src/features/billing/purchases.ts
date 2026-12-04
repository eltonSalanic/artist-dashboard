import Purchases, {
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesError,
  type PurchasesOffering,
  type PurchasesPackage,
} from 'react-native-purchases';
import RevenueCatUI from 'react-native-purchases-ui';
import { SUPPORT, type SupportAmount, type SupportMode } from '@artist/shared';
import { env } from '@/lib/env';

/**
 * RevenueCat on the phone, for pay what you want (docs/billing.md). Band Wall
 * is free; these buy optional support. Before anything is bought or restored
 * the SDK is logged in as the user's id, the app user id the API's webhook
 * matches on.
 *
 * Configured lazily, from the Support sheet, so a build without a key (or a
 * person who never opens the sheet) never starts the SDK.
 */
let configured = false;

export const billingAvailable = () => !!env.revenueCatKey;

async function ready(userId: string) {
  if (!env.revenueCatKey) throw new Error("Payments aren't set up in this build.");
  if (!configured) {
    Purchases.configure({ apiKey: env.revenueCatKey, appUserID: userId });
    configured = true;
  } else if ((await Purchases.getAppUserID()) !== userId) {
    await Purchases.logIn(userId);
  }
}

export interface SupportOption extends SupportAmount {
  mode: SupportMode;
  /** The store's price ("$9.99", "€10,99"), or the dollar amount when it didn't load. */
  price: string;
  /** Null when the offering didn't load: nothing to buy, the price is the fallback. */
  pkg: PurchasesPackage | null;
}

/** Each amount matched to its package in the offering, by package or product id. */
export function optionsFrom(
  offering: PurchasesOffering | null | undefined,
): Record<SupportMode, SupportOption[]> {
  const packages = offering?.availablePackages ?? [];
  const find = (a: SupportAmount) =>
    packages.find((p) => p.identifier === a.packageId) ??
    packages.find((p) => p.product.identifier === a.productId) ??
    null;
  const of = (mode: SupportMode): SupportOption[] =>
    SUPPORT[mode].map((a) => {
      const pkg = find(a);
      return { ...a, mode, pkg, price: pkg?.product.priceString ?? `$${a.amount}` };
    });
  return { oneTime: of('oneTime'), monthly: of('monthly') };
}

/** The amounts with no store behind them: what the sheet shows before (or without) RevenueCat. */
export const fallbackOptions = () => optionsFrom(null);

/**
 * The `support` offering, fetched by its identifier: it isn't the project's
 * current offering, so `offerings.current` would be the wrong one.
 */
export async function supportOptions(userId: string): Promise<Record<SupportMode, SupportOption[]>> {
  await ready(userId);
  const offerings = await Purchases.getOfferings();
  return optionsFrom(offerings.all[SUPPORT.offering]);
}

export const hasMonthlySupport = (info: CustomerInfo) =>
  SUPPORT.entitlement in info.entitlements.active;

export type SupportOutcome = 'purchased' | 'cancelled';

/** Buys one support package. Backing out of the store sheet is not an error. */
export async function buySupport(userId: string, pkg: PurchasesPackage): Promise<SupportOutcome> {
  await ready(userId);
  try {
    await Purchases.purchasePackage(pkg);
    return 'purchased';
  } catch (error) {
    if ((error as PurchasesError).code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
      return 'cancelled';
    }
    throw error;
  }
}

/**
 * Restores this store account's purchases onto this person. True when there
 * was anything to restore: monthly support, or a tip.
 */
export async function restoreSupport(userId: string): Promise<boolean> {
  await ready(userId);
  const info = await Purchases.restorePurchases();
  return hasMonthlySupport(info) || info.nonSubscriptionTransactions.length > 0;
}

/** RevenueCat's Customer Center: cancel or change monthly support, ask for a refund. */
export async function manageMonthlySupport(userId: string): Promise<void> {
  await ready(userId);
  await RevenueCatUI.presentCustomerCenter();
}
