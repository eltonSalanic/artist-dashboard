import { Injectable, NotFoundException } from '@nestjs/common';
import { resolveBoardTheme, type UpdateProfileDto } from '@artist/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivityService } from '../activity/activity.service.js';
import {
  SUMMARY_OWNER_SELECT,
  toBoardSummary,
} from '../boards/board-summary.js';
import { BillingService } from '../billing/billing.service.js';
import type { AuthUser } from '../auth/current-user.decorator.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly billing: BillingService,
  ) {}

  /**
   * Idempotent first-call setup for a signed-in user:
   * 1. Adopt an orphaned User row with the same email (see below), then
   *    upsert the local User row.
   * 2. Activate any pending invites matching the email.
   *
   * Steps that trust the email (adopting a row, joining from an invite) need
   * it verified. Signing up with a password proves nothing about the address,
   * so without this anyone could sign up as an invited bandmate and take their
   * seat. An invite code proves it, and Better Auth marks it verified.
   *
   * It never creates a band: someone who signs up with no invite lands on
   * "Join or create one" and starts a band themselves (POST /boards).
   */
  async bootstrap(auth: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      // The name given at sign-up (or saved by `updateProfile` before this row
      // existed) lives on the sign-in account; an account without one falls
      // back to the start of the email. The lock makes `updateProfile` wait for
      // this transaction: a phone saves the name straight after joining, so
      // otherwise the save can miss a User row that isn't committed yet.
      const [account] = await tx.$queryRaw<
        { name: string | null; emailVerified: boolean }[]
      >`
        SELECT "name", "emailVerified" FROM "AuthUser"
        WHERE "id" = ${auth.userId} FOR UPDATE`;
      const displayName = account?.name?.trim() || auth.email.split('@')[0];
      const emailVerified = account?.emailVerified === true;

      // Accounts made under Supabase Auth left User rows whose id matches no
      // sign-in account. Signing up again with that email takes the row over
      // (every foreign key to User cascades on update), so the bands and
      // history come along. A row that still belongs to a live account, or an
      // account whose email isn't verified, is never touched: the upsert below
      // then fails on the unique email.
      const sameEmail = await tx.user.findUnique({
        where: { email: auth.email },
        select: { id: true },
      });
      if (emailVerified && sameEmail && sameEmail.id !== auth.userId) {
        const owner = await tx.authUser.findUnique({
          where: { id: sameEmail.id },
          select: { id: true },
        });
        if (!owner) {
          await tx.user.update({
            where: { id: sameEmail.id },
            data: { id: auth.userId },
          });
        }
      }

      await tx.user.upsert({
        where: { id: auth.userId },
        update: { email: auth.email },
        create: { id: auth.userId, email: auth.email, displayName },
      });

      // Unverified: the invites wait. Re-sending one mails a code to this
      // address (InviteMailer), and signing in with it verifies the email.
      const pendingInvites = emailVerified
        ? await tx.invite.findMany({
            where: { email: auth.email, status: 'PENDING' },
          })
        : [];
      for (const invite of pendingInvites) {
        const existingMembership = await tx.membership.findUnique({
          where: {
            boardId_userId: { boardId: invite.boardId, userId: auth.userId },
          },
        });
        await tx.membership.upsert({
          where: {
            boardId_userId: { boardId: invite.boardId, userId: auth.userId },
          },
          update: {},
          create: {
            boardId: invite.boardId,
            userId: auth.userId,
            role: invite.role,
          },
        });
        await tx.invite.update({
          where: { id: invite.id },
          data: { status: 'ACCEPTED' },
        });
        // The board gains a member the first time an invite converts; the
        // actor is the person joining.
        if (!existingMembership) {
          await this.activity.log(tx, {
            boardId: invite.boardId,
            type: 'MEMBER_ASSIGNED',
            actorId: auth.userId,
            meta: {
              memberId: auth.userId,
              memberName: displayName,
              role: invite.role,
              joinedBoard: true,
            },
          });
        }
      }
    });

    return this.me(auth);
  }

  /**
   * Sets your name. It goes on the sign-in account too, so a bootstrap that
   * hasn't run yet (a phone saving the name straight after joining) still
   * starts the User row with it.
   */
  async updateProfile(auth: AuthUser, dto: UpdateProfileDto) {
    await this.prisma.$transaction([
      this.prisma.authUser.update({
        where: { id: auth.userId },
        data: { name: dto.displayName },
      }),
      this.prisma.user.updateMany({
        where: { id: auth.userId },
        data: { displayName: dto.displayName },
      }),
    ]);
  }

  async me(auth: AuthUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      include: {
        memberships: {
          orderBy: { createdAt: 'asc' },
          include: {
            board: { include: { owner: SUMMARY_OWNER_SELECT } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('User not bootstrapped');

    const membership = user.memberships[0] ?? null;
    const board = membership?.board ?? null;
    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
      },
      /**
       * Every board the caller belongs to, with their role on each. Ordered
       * oldest-first, so `boards[0]` is always the board the two legacy fields
       * below describe.
       */
      boards: user.memberships.map((m) =>
        toBoardSummary(m, auth.userId, this.billing.enforced),
      ),
      /**
       * `membership` and `board` are the pre-multi-board shape, kept populated
       * with the first membership.
       *
       * They are not deprecated-but-dead: fifteen files in apps/web read them,
       * six of them reading `board` directly, and app-shell.tsx gates the whole
       * authenticated app on `board` being non-null. Removing them here would
       * turn an additive API change into a web migration, which is a separate
       * decision taken at a separate time.
       *
       * The consequence is deliberate and known: web still shows only the first
       * board. Closing that is its own phase — see docs/mobile-app.md (P15).
       */
      membership: membership
        ? { id: membership.id, role: membership.role }
        : null,
      // The theme rides along on /me so the dashboard paints the board's colors
      // on first render, without a second round-trip to GET /boards/:id.
      board: board
        ? { ...withoutOwner(board), theme: resolveBoardTheme(board.theme) }
        : null,
    };
  }
}

/** The owner's subscription is for the band list, not this legacy field. */
function withoutOwner<T extends { owner: unknown }>(board: T) {
  const rest: Partial<T> = { ...board };
  delete rest.owner;
  return rest as Omit<T, 'owner'>;
}
