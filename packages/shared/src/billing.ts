import { z } from 'zod';
import type { SubscriptionStatus, SubscriptionStore } from './enums';

/**
 * Band Wall is free. Since 2026-12 nothing is behind a subscription: anyone
 * can start as many bands as they like, and no band ever locks. People who
 * find it useful can pay what they want, once or monthly, from the Support
 * sheet on the You tab (docs/billing.md).
 *
 * RevenueCat is still the source of truth for purchases. The user's id is the
 * RevenueCat app user id (the phone calls `Purchases.logIn(userId)`), so a
 * purchase lands on the person who made it.
 */

/** Apple and Google want Terms and Privacy links where anything is sold. */
export const BAND_WALL_LINKS = {
  terms: 'https://bandwall.app/terms',
  privacy: 'https://bandwall.app/privacy',
} as const;

/**
 * The entitlement of the retired Band Wall subscription. Nothing grants
 * anything for it any more; the webhook records its events and ignores them.
 */
export const LEGACY_BAND_WALL_ENTITLEMENT = 'band_wall';

export type SupportMode = 'oneTime' | 'monthly';

export interface SupportAmount {
  /** Package identifier in the `support` offering. */
  packageId: string;
  /** App Store product id. */
  productId: string;
  /** Whole US dollars, the fallback label when the store's price can't load. */
  amount: number;
}

const tip = (amount: number): SupportAmount => ({
  packageId: `tip_${amount}`,
  productId: `bandwall.tip.${amount}`,
  amount,
});
const monthly = (amount: number): SupportAmount => ({
  packageId: `supporter_${amount}`,
  productId: `bandwall.supporter.${amount}`,
  amount,
});

/**
 * Pay what you want. One-time tips are consumables; monthly support is an
 * auto-renewing subscription that grants the `supporter` entitlement. The
 * apps fetch the `support` offering by its identifier (not the current
 * offering) and show each package's store price.
 */
export const SUPPORT = {
  offering: 'support',
  entitlement: 'supporter',
  /** A one-time tip makes you a supporter for this many days. */
  tipDays: 30,
  currency: 'USD',
  oneTime: [3, 10, 20, 67, 69, 100].map(tip),
  monthly: [5, 10, 20, 50].map(monthly),
} as const;

export const TIP_PRODUCT_PREFIX = 'bandwall.tip.';

/** Whether a store product is a one-time tip. */
export function isTipProduct(productId: string | null | undefined): boolean {
  return !!productId && productId.startsWith(TIP_PRODUCT_PREFIX);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Where a supporter's tip time runs to after one more tip: 30 days on from
 * whichever is later, the time they already have or the moment of this tip.
 * Counting from the purchase rather than "now" keeps an old tip that only
 * arrives late (a restore on a new phone) from granting a fresh month.
 */
export function extendSupporterUntil(
  current: Date | null | undefined,
  purchasedAt: Date,
): Date {
  const from = Math.max(current?.getTime() ?? 0, purchasedAt.getTime());
  return new Date(from + SUPPORT.tipDays * DAY_MS);
}

/** The fields `isPro` needs, so it works on a DB row and a DTO alike. */
export interface SubscriptionLike {
  status: SubscriptionStatus | null;
  currentPeriodEnd: Date | string | null;
}

/**
 * Whether a subscription gives access right now. Access lasts until the paid
 * period ends: a cancelled or billing-retry subscription keeps it, and only
 * EXPIRED (or a period end in the past) ends it. A null period end is a
 * grant with no end.
 */
export function isPro(
  subscription: SubscriptionLike | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!subscription?.status || subscription.status === 'EXPIRED') return false;
  if (subscription.currentPeriodEnd == null) return true;
  return new Date(subscription.currentPeriodEnd).getTime() > now.getTime();
}

/** What makes someone a supporter: tip time left, or monthly support. */
export interface SupporterLike {
  supporterUntil: Date | string | null;
  /** The monthly `supporter` subscription, if any. */
  monthly: (SubscriptionLike & { entitlement?: string }) | null;
}

/** Whether monthly support is active (a legacy band_wall row never counts). */
export function isMonthlySupporter(
  monthly: SupporterLike['monthly'],
  now: Date = new Date(),
): boolean {
  if (!monthly) return false;
  if (monthly.entitlement !== undefined && monthly.entitlement !== SUPPORT.entitlement) {
    return false;
  }
  return isPro(monthly, now);
}

/** Whether someone is a supporter right now: a gold name. */
export function isSupporterActive(
  s: SupporterLike | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!s) return false;
  if (s.supporterUntil && new Date(s.supporterUntil).getTime() > now.getTime()) {
    return true;
  }
  return isMonthlySupporter(s.monthly, now);
}

/**
 * What kind of supporter someone is right now, for the gold name (every
 * supporter) and the gold heart badge (monthly ones). Monthly wins when
 * someone has both.
 */
export type SupporterKind = 'monthly' | 'tip';

export function supporterKindOf(
  s: SupporterLike | null | undefined,
  now: Date = new Date(),
): SupporterKind | null {
  if (!s) return null;
  if (isMonthlySupporter(s.monthly, now)) return 'monthly';
  if (s.supporterUntil && new Date(s.supporterUntil).getTime() > now.getTime()) {
    return 'tip';
  }
  return null;
}

/** Your monthly support, as `GET /me/support` reports it. */
export interface MonthlySupportDto {
  active: boolean;
  status: SubscriptionStatus;
  store: SubscriptionStore;
  productId: string;
  currentPeriodEnd: string | null;
  willRenew: boolean;
}

/** What `GET /me/support` returns. */
export interface MySupportDto {
  /** A supporter right now, from a tip or monthly support. */
  isSupporter: boolean;
  /** Which kind, for the gold name and heart on your own You tab. */
  supporterKind: SupporterKind | null;
  /** When tip time runs out. Null with no tips. */
  supporterUntil: string | null;
  monthly: MonthlySupportDto | null;
  /** On the Thanks list. */
  showOnThanks: boolean;
  /** The name on the Thanks list; null uses your display name. */
  thanksName: string | null;
  /** A band, studio or label to show next to the name. */
  projectName: string | null;
  firstSupportedAt: string | null;
  lastSupportedAt: string | null;
  /** The "Just kidding" welcome has been shown to you. */
  introSeen: boolean;
}

export const updateSupportSchema = z
  .object({
    showOnThanks: z.boolean(),
    thanksName: z.string().trim().min(1).max(60).nullable(),
    projectName: z.string().trim().max(80).nullable(),
  })
  .partial();
export type UpdateSupportDto = z.infer<typeof updateSupportSchema>;

/** One name on the Thanks list. */
export interface ThanksEntryDto {
  name: string;
  project: string | null;
  /** Supports monthly right now. */
  monthly: boolean;
}

export const MONTHLY_PRODUCT_PREFIX = 'bandwall.supporter.';

/**
 * The dollar tier a support product was sold at, from its id
 * (`bandwall.tip.20` is 20). The store charges the local price for that
 * tier, so outside the US this is the tier, not the exact charge. Null for a
 * product id that isn't one of ours.
 */
export function supportAmountOf(productId: string): number | null {
  const match = /^bandwall\.(?:tip|supporter)\.(\d+)$/.exec(productId);
  return match ? Number(match[1]) : null;
}

/** One payment in "Your support": a tip, or one month of monthly support. */
export interface SupportHistoryItemDto {
  kind: SupportMode;
  /** The dollar tier (`supportAmountOf`); null for a product we don't know. */
  amount: number | null;
  productId: string;
  /** When it was paid. */
  at: string;
}
