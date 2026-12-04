import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SUPPORT,
  extendSupporterUntil,
  isMonthlySupporter,
  isSupporterActive,
  supporterKindOf,
  isTipProduct,
  supportAmountOf,
  type MySupportDto,
  type SupportHistoryItemDto,
  type SubscriptionStatus,
  type SubscriptionStore,
  type ThanksEntryDto,
  type UpdateSupportDto,
} from '@artist/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { activeEntitlement, tipPurchases } from './revenuecat-customer.js';
import type { RevenueCatEvent } from './revenuecat-event.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Our store enum from RevenueCat's. RC_BILLING is Web Billing, which charges
 * through the connected Stripe account. */
const STORES: Record<string, SubscriptionStore> = {
  APP_STORE: 'APP_STORE',
  MAC_APP_STORE: 'APP_STORE',
  PLAY_STORE: 'PLAY_STORE',
  STRIPE: 'STRIPE',
  RC_BILLING: 'STRIPE',
  PROMOTIONAL: 'PROMOTIONAL',
};
/** Anything else (RevenueCat's Test Store, a store we don't sell on) reads as a grant. */
const storeOf = (store: string | null | undefined): SubscriptionStore =>
  STORES[store ?? ''] ?? 'PROMOTIONAL';

/**
 * What each event does to someone's monthly support. Access is never revoked
 * before EXPIRATION: a cancellation only turns auto-renew off, and a billing
 * issue is GRACE while the store retries.
 */
const STATUS_FOR: Record<string, SubscriptionStatus> = {
  INITIAL_PURCHASE: 'ACTIVE',
  RENEWAL: 'ACTIVE',
  UNCANCELLATION: 'ACTIVE',
  PRODUCT_CHANGE: 'ACTIVE',
  CANCELLATION: 'CANCELLED',
  BILLING_ISSUE: 'GRACE',
  EXPIRATION: 'EXPIRED',
};
/** Events that mean money changed hands: they stamp the supported dates. */
const PAID = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'NON_RENEWING_PURCHASE']);
/** Events that are one month of monthly support paid: kept for the history. */
const MONTHLY_CHARGE = new Set(['INITIAL_PURCHASE', 'RENEWAL']);
/** How far back "Your support" goes. */
const HISTORY_LIMIT = 100;

const REVENUECAT_API = 'https://api.revenuecat.com/v1';
const REVENUECAT_TIMEOUT_MS = 5_000;

export type WebhookOutcome =
  'applied' | 'duplicate' | 'ignored' | 'unknown_user';

type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
type Db = PrismaService | Tx;

/**
 * Pay what you want (docs/billing.md). Band Wall is free; this keeps track of
 * who supports it, from RevenueCat's webhook and the app's confirm call:
 * one-time tips (30 days each, stacking) in `Supporter.supporterUntil` and
 * `SupportTip`, monthly support in `UserSubscription`.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getMine(userId: string): Promise<MySupportDto> {
    const [user, supporter, monthly] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { supportIntroSeenAt: true },
      }),
      this.prisma.supporter.findUnique({ where: { userId } }),
      this.prisma.userSubscription.findUnique({ where: { userId } }),
    ]);
    // The retired band_wall subscription isn't support.
    const ours = monthly?.entitlement === SUPPORT.entitlement ? monthly : null;
    const standing = {
      supporterUntil: supporter?.supporterUntil ?? null,
      monthly: ours,
    };
    return {
      isSupporter: isSupporterActive(standing),
      supporterKind: supporterKindOf(standing),
      supporterUntil: supporter?.supporterUntil?.toISOString() ?? null,
      monthly: ours
        ? {
            active: isMonthlySupporter(ours),
            status: ours.status,
            store: ours.store,
            productId: ours.productId,
            currentPeriodEnd: ours.currentPeriodEnd?.toISOString() ?? null,
            willRenew: ours.willRenew,
          }
        : null,
      showOnThanks: supporter?.showOnThanks ?? false,
      thanksName: supporter?.thanksName ?? null,
      projectName: supporter?.projectName ?? null,
      firstSupportedAt: supporter?.firstSupportedAt?.toISOString() ?? null,
      lastSupportedAt: supporter?.lastSupportedAt?.toISOString() ?? null,
      introSeen: !!user?.supportIntroSeenAt,
    };
  }

  /** The Thanks list details from the thank-you screen. */
  async update(userId: string, dto: UpdateSupportDto): Promise<MySupportDto> {
    await this.prisma.supporter.upsert({
      where: { userId },
      create: { userId, ...dto },
      update: dto,
    });
    return this.getMine(userId);
  }

  /** The "Just kidding" welcome has been shown: never again. */
  async markIntroSeen(userId: string): Promise<{ introSeen: true }> {
    await this.prisma.user.updateMany({
      where: { id: userId, supportIntroSeenAt: null },
      data: { supportIntroSeenAt: new Date() },
    });
    return { introSeen: true };
  }

  /**
   * Everyone who has supported Band Wall and asked to be on the Thanks list,
   * alphabetical. Thanks don't expire: a past supporter stays on it.
   */
  async thanks(): Promise<ThanksEntryDto[]> {
    const rows = await this.prisma.supporter.findMany({
      where: { showOnThanks: true, firstSupportedAt: { not: null } },
      select: {
        thanksName: true,
        projectName: true,
        user: {
          select: {
            displayName: true,
            subscription: {
              select: {
                entitlement: true,
                status: true,
                currentPeriodEnd: true,
              },
            },
          },
        },
      },
    });
    return rows
      .map((r) => ({
        name: (r.thanksName ?? r.user.displayName).trim(),
        project: r.projectName?.trim() || null,
        monthly: isMonthlySupporter(r.user.subscription),
      }))
      .filter((r) => r.name.length > 0)
      .sort((a, b) =>
        a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
      );
  }

  /**
   * Asks RevenueCat directly, for when the app knows about a purchase before
   * the webhook has arrived (or a webhook can't arrive at all). It only adds:
   * active monthly support, and tips not counted yet (each store transaction
   * counts once, whichever path sees it first). Without a key, or if
   * RevenueCat fails, you get your support as it stood.
   */
  async syncFromRevenueCat(userId: string): Promise<MySupportDto> {
    const key = this.config.get<string>('REVENUECAT_SECRET_API_KEY');
    if (key) {
      try {
        await this.applyRevenueCatCustomer(userId, key);
      } catch (error) {
        this.logger.warn(`RevenueCat sync failed: ${String(error)}`);
      }
    }
    return this.getMine(userId);
  }

  private async applyRevenueCatCustomer(userId: string, key: string) {
    const response = await fetch(
      `${REVENUECAT_API}/subscribers/${encodeURIComponent(userId)}`,
      {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(REVENUECAT_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new Error(`RevenueCat answered ${response.status}`);
    }
    const body: unknown = await response.json();

    for (const tip of tipPurchases(body)) {
      await this.prisma.$transaction((tx) =>
        this.applyTip(tx, userId, {
          ...tip,
          store: storeOf(tip.store),
        }),
      );
    }

    const active = activeEntitlement(body, new Date());
    if (!active) return;
    const fields = {
      entitlement: SUPPORT.entitlement,
      status: active.billingIssue
        ? ('GRACE' as const)
        : active.cancelled
          ? ('CANCELLED' as const)
          : ('ACTIVE' as const),
      store: storeOf(active.store),
      productId: active.productId,
      currentPeriodEnd: active.expiresAt,
      willRenew: !active.cancelled,
      isTrial: active.isTrial,
      revenueCatAppUserId: userId,
    };
    await this.prisma.userSubscription.upsert({
      where: { userId },
      create: { userId, ...fields },
      update: fields,
    });
    if (active.latestCharge && !active.isTrial) {
      await this.recordMonthlyCharge(this.prisma, userId, {
        productId: active.productId,
        store: fields.store,
        ...active.latestCharge,
      });
    }
    await this.stampSupported(this.prisma, userId, new Date());
  }

  /**
   * Applies one RevenueCat event. The event id is recorded in the same
   * transaction as the change, so a repeat delivery is skipped, and a failure
   * leaves no record and RevenueCat's retry gets another go.
   *
   * Two copies of one event arriving at once both pass the first check; the
   * second then fails on the event id's unique key, answers 500, and its
   * retry finds the id and is skipped.
   */
  async handleEvent(event: RevenueCatEvent): Promise<WebhookOutcome> {
    const seen = await this.prisma.billingWebhookEvent.findUnique({
      where: { id: event.id },
      select: { id: true },
    });
    if (seen) return 'duplicate';

    return this.prisma.$transaction(async (tx) => {
      const userIds = await this.usersFor(event, tx);
      await tx.billingWebhookEvent.create({
        data: { id: event.id, type: event.type, userId: userIds[0] },
      });

      if (event.type === 'TRANSFER') {
        return this.transfer(event, tx);
      }
      const isTip =
        event.type === 'NON_RENEWING_PURCHASE' &&
        isTipProduct(event.product_id);
      const status = STATUS_FOR[event.type];
      if (!isTip && (!status || !this.isMonthlySupport(event)))
        return 'ignored';

      const [userId] = userIds;
      if (!userId) {
        this.logger.warn(
          `RevenueCat ${event.type} ${event.id} names no user we know`,
        );
        return 'unknown_user';
      }

      if (isTip) {
        await this.applyTip(tx, userId, {
          productId: event.product_id!,
          storeTransactionId: event.transaction_id ?? event.id,
          store: storeOf(event.store),
          purchasedAt: new Date(
            event.purchased_at_ms ?? event.event_timestamp_ms ?? Date.now(),
          ),
        });
        return 'applied';
      }

      const fields = {
        entitlement: SUPPORT.entitlement,
        status,
        store: storeOf(event.store),
        // Every purchase event names its product; this only keeps the
        // column filled if one ever doesn't.
        productId: event.product_id ?? 'unknown',
        currentPeriodEnd:
          event.expiration_at_ms == null
            ? null
            : new Date(event.expiration_at_ms),
        willRenew: status === 'ACTIVE' || status === 'GRACE',
        isTrial: event.period_type === 'TRIAL',
        revenueCatAppUserId: userId,
      };
      await tx.userSubscription.upsert({
        where: { userId },
        create: { userId, ...fields },
        update: fields,
      });
      if (MONTHLY_CHARGE.has(event.type) && !fields.isTrial) {
        await this.recordMonthlyCharge(tx, userId, {
          productId: fields.productId,
          storeTransactionId: event.transaction_id ?? event.id,
          store: fields.store,
          chargedAt: new Date(
            event.purchased_at_ms ?? event.event_timestamp_ms ?? Date.now(),
          ),
        });
      }
      if (PAID.has(event.type)) {
        await this.stampSupported(
          tx,
          userId,
          new Date(
            event.purchased_at_ms ?? event.event_timestamp_ms ?? Date.now(),
          ),
        );
      }
      return 'applied';
    });
  }

  /**
   * Counts one tip: 30 more days of supporter, stacking onto time left. The
   * store transaction id is unique, so a tip the webhook and the app's
   * confirm call both see still counts once.
   */
  private async applyTip(
    tx: Tx,
    userId: string,
    tip: {
      productId: string;
      storeTransactionId: string;
      store: SubscriptionStore;
      purchasedAt: Date;
    },
  ): Promise<boolean> {
    const counted = await tx.supportTip.findUnique({
      where: { storeTransactionId: tip.storeTransactionId },
      select: { id: true },
    });
    if (counted) return false;
    await tx.supportTip.create({ data: { userId, ...tip } });
    const current = await tx.supporter.findUnique({
      where: { userId },
      select: { supporterUntil: true },
    });
    const supporterUntil = extendSupporterUntil(
      current?.supporterUntil,
      tip.purchasedAt,
    );
    await tx.supporter.upsert({
      where: { userId },
      create: { userId, supporterUntil },
      update: { supporterUntil },
    });
    await this.stampSupported(tx, userId, tip.purchasedAt);
    return true;
  }

  /**
   * Keeps one month of monthly support for the history. Seen twice (webhook
   * and confirm call), it's kept once: the store transaction id is unique.
   */
  private async recordMonthlyCharge(
    db: Db,
    userId: string,
    charge: {
      productId: string;
      storeTransactionId: string;
      store: SubscriptionStore;
      chargedAt: Date;
    },
  ) {
    await db.monthlySupportCharge.upsert({
      where: { storeTransactionId: charge.storeTransactionId },
      create: { userId, ...charge },
      update: {},
    });
  }

  /**
   * "Your support": every tip and every month of monthly support you've
   * paid, newest first.
   */
  async history(userId: string): Promise<SupportHistoryItemDto[]> {
    const [tips, charges] = await Promise.all([
      this.prisma.supportTip.findMany({
        where: { userId },
        orderBy: { purchasedAt: 'desc' },
        take: HISTORY_LIMIT,
        select: { productId: true, purchasedAt: true },
      }),
      this.prisma.monthlySupportCharge.findMany({
        where: { userId },
        orderBy: { chargedAt: 'desc' },
        take: HISTORY_LIMIT,
        select: { productId: true, chargedAt: true },
      }),
    ]);
    const items = [
      ...tips.map((t) => ({
        kind: 'oneTime' as const,
        productId: t.productId,
        at: t.purchasedAt,
      })),
      ...charges.map((c) => ({
        kind: 'monthly' as const,
        productId: c.productId,
        at: c.chargedAt,
      })),
    ];
    return items
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, HISTORY_LIMIT)
      .map((i) => ({
        kind: i.kind,
        amount: supportAmountOf(i.productId),
        productId: i.productId,
        at: i.at.toISOString(),
      }));
  }

  /** First and last time this person paid anything. */
  private async stampSupported(db: Db, userId: string, at: Date) {
    const row = await db.supporter.findUnique({
      where: { userId },
      select: { firstSupportedAt: true, lastSupportedAt: true },
    });
    const first =
      !row?.firstSupportedAt || at < row.firstSupportedAt
        ? at
        : row.firstSupportedAt;
    const last =
      !row?.lastSupportedAt || at > row.lastSupportedAt
        ? at
        : row.lastSupportedAt;
    await db.supporter.upsert({
      where: { userId },
      create: { userId, firstSupportedAt: first, lastSupportedAt: last },
      update: { firstSupportedAt: first, lastSupportedAt: last },
    });
  }

  /**
   * A restore under another account moved the purchase. The event carries no
   * product or period, so the receiving person takes over the sender's
   * monthly row as it stood, and the sender's ends. Tips already counted stay
   * where they were.
   */
  private async transfer(
    event: RevenueCatEvent,
    tx: Tx,
  ): Promise<WebhookOutcome> {
    const from = await this.knownUsers(event.transferred_from ?? [], tx);
    const to = await this.knownUsers(event.transferred_to ?? [], tx);
    const source = from.length
      ? await tx.userSubscription.findUnique({ where: { userId: from[0] } })
      : null;

    if (source && to[0]) {
      const fields = {
        entitlement: source.entitlement,
        status: source.status,
        store: source.store,
        productId: source.productId,
        currentPeriodEnd: source.currentPeriodEnd,
        willRenew: source.willRenew,
        isTrial: source.isTrial,
        revenueCatAppUserId: to[0],
      };
      await tx.userSubscription.upsert({
        where: { userId: to[0] },
        create: { userId: to[0], ...fields },
        update: fields,
      });
    }
    if (from.length) {
      await tx.userSubscription.updateMany({
        where: { userId: { in: from } },
        data: { status: 'EXPIRED', willRenew: false },
      });
    }
    return from.length || to.length ? 'applied' : 'unknown_user';
  }

  /**
   * Monthly support: the event names the `supporter` entitlement, or (with no
   * entitlement list, as older API versions send) a supporter product. The
   * retired band_wall subscription's events are recorded and ignored.
   */
  private isMonthlySupport(event: RevenueCatEvent): boolean {
    const ids = event.entitlement_ids;
    if (ids) return ids.includes(SUPPORT.entitlement);
    return SUPPORT.monthly.some((m) => m.productId === event.product_id);
  }

  /**
   * The person this event is about. The app user id is the user's id, but a
   * purchase made before `logIn` lands on an anonymous id that later gets the
   * user's id as an alias, so every id the event names is tried.
   */
  private async usersFor(event: RevenueCatEvent, tx: Tx): Promise<string[]> {
    const ids = [
      event.app_user_id,
      event.original_app_user_id,
      ...(event.aliases ?? []),
    ].filter((id): id is string => !!id);
    return this.knownUsers(ids, tx);
  }

  private async knownUsers(ids: string[], tx: Tx): Promise<string[]> {
    // Not a uuid is not a user, and would make Postgres reject the query.
    const candidates = [...new Set(ids.filter((id) => UUID.test(id)))];
    if (candidates.length === 0) return [];
    const users = await tx.user.findMany({
      where: { id: { in: candidates } },
      select: { id: true },
    });
    const known = new Set(users.map((u) => u.id));
    return candidates.filter((id) => known.has(id));
  }
}
