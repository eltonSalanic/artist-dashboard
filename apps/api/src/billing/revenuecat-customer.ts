import { z } from 'zod';
import { SUPPORT, isTipProduct } from '@artist/shared';

const date = z.string().nullish();

/**
 * The parts of RevenueCat's `GET /v1/subscribers/:id` we read. Everything else
 * passes through, and a subscription can be missing for a promotional grant.
 * https://www.revenuecat.com/docs/api-v1#tag/customers
 */
const subscriberSchema = z
  .object({
    subscriber: z
      .object({
        entitlements: z.record(
          z.string(),
          z
            .object({
              expires_date: date,
              grace_period_expires_date: date,
              product_identifier: z.string(),
            })
            .loose(),
        ),
        subscriptions: z.record(
          z.string(),
          z
            .object({
              // normal | trial | intro | prepaid
              period_type: z.string().nullish(),
              store: z.string().nullish(),
              unsubscribe_detected_at: date,
              billing_issues_detected_at: date,
              // The latest charge: the first month or the last renewal.
              purchase_date: date,
              store_transaction_id: z.string().nullish(),
            })
            .loose(),
        ),
        // One-time purchases, by product id.
        non_subscriptions: z
          .record(
            z.string(),
            z.array(
              z
                .object({
                  id: z.string(),
                  purchase_date: z.string(),
                  store: z.string().nullish(),
                  store_transaction_id: z.string().nullish(),
                })
                .loose(),
            ),
          )
          .optional(),
      })
      .loose(),
  })
  .loose();

export interface ActiveEntitlement {
  productId: string;
  store: string | null;
  expiresAt: Date | null;
  isTrial: boolean;
  cancelled: boolean;
  billingIssue: boolean;
  /** The latest charge, when RevenueCat names its store transaction. */
  latestCharge: { storeTransactionId: string; chargedAt: Date } | null;
}

export interface TipPurchase {
  productId: string;
  /** The store's transaction id, else RevenueCat's own id for the purchase. */
  storeTransactionId: string;
  store: string | null;
  purchasedAt: Date;
}

/**
 * The `supporter` entitlement (monthly support), if it's active right now.
 * Null covers a person RevenueCat has never seen and one whose support has
 * run out.
 */
export function activeEntitlement(
  body: unknown,
  now: Date,
): ActiveEntitlement | null {
  const { subscriber } = subscriberSchema.parse(body);
  const entitlement = subscriber.entitlements[SUPPORT.entitlement];
  if (!entitlement) return null;

  // Null is a lifetime purchase or a grant with no end.
  const end = entitlement.grace_period_expires_date ?? entitlement.expires_date;
  if (end && new Date(end) <= now) return null;

  const productId = entitlement.product_identifier;
  const subscription = subscriber.subscriptions[productId];
  return {
    productId,
    store: subscription?.store?.toUpperCase() ?? null,
    expiresAt: entitlement.expires_date
      ? new Date(entitlement.expires_date)
      : null,
    isTrial: subscription?.period_type === 'trial',
    cancelled: !!subscription?.unsubscribe_detected_at,
    billingIssue: !!subscription?.billing_issues_detected_at,
    latestCharge:
      subscription?.store_transaction_id && subscription.purchase_date
        ? {
            storeTransactionId: subscription.store_transaction_id,
            chargedAt: new Date(subscription.purchase_date),
          }
        : null,
  };
}

/** Every one-time tip this person has bought, oldest first. */
export function tipPurchases(body: unknown): TipPurchase[] {
  const { subscriber } = subscriberSchema.parse(body);
  return Object.entries(subscriber.non_subscriptions ?? {})
    .filter(([productId]) => isTipProduct(productId))
    .flatMap(([productId, purchases]) =>
      purchases.map((p) => ({
        productId,
        storeTransactionId: p.store_transaction_id ?? p.id,
        store: p.store?.toUpperCase() ?? null,
        purchasedAt: new Date(p.purchase_date),
      })),
    )
    .sort((a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime());
}
