import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { bearer, emailOTP } from 'better-auth/plugins';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { CLIENT_IP_HEADER, clientIp } from '../common/client-ip.js';
import { AUTH_BASE_PATH } from './auth.tokens.js';
import {
  TOO_MANY_CODE_REQUESTS,
  type CodeSendAttempt,
  type CodeSendVerdict,
} from './code-send-limiter.js';
import { verifyAnyPassword } from './password.js';
import { socialProviders, type SocialOptions } from './social-providers.js';

/** A session lasts this long and slides forward while it's used. */
const SESSION_DAYS = 30;

/** Invite codes, like Supabase's before them, last an hour and work once. */
export const INVITE_CODE_TTL_SECONDS = 60 * 60;

export interface AuthOptions extends SocialOptions {
  prisma: PrismaClient;
  secret: string;
  /** The API's public origin; Better Auth builds its own URLs from it. */
  baseURL: string;
  /** Origins allowed to call the auth routes from a browser. */
  trustedOrigins: string[];
  /** Mails the 6-digit invite code. Called for `sign-in` codes only. */
  sendInviteCode(email: string, code: string): Promise<void>;
  /** Mails the 6-digit code that confirms a new account's email. */
  sendVerifyEmailCode(email: string, code: string): Promise<void>;
  /** Per-IP and per-address cap on code emails (CodeSendLimiter.check). */
  limitCodeSends?(attempt: CodeSendAttempt): Promise<CodeSendVerdict>;
}

/**
 * The one place that configures Better Auth. Users and sessions live in our
 * Postgres (the Auth* Prisma models); the apps hold an opaque session token
 * and send it as `Authorization: Bearer …` (the `bearer` plugin), because the
 * web app and the API sit on different sites and cookies would be third-party.
 *
 * Invites use the email-code plugin: `InviteMailer` asks for a `sign-in` code,
 * and signing in with it creates the account if there isn't one yet.
 *
 * A new email + password account must confirm its email before it gets a
 * session. Sign-up mails an `email-verification` code (the plugin stands in
 * for Better Auth's link email), signing in unconfirmed mails a fresh one and
 * answers EMAIL_NOT_VERIFIED, and entering the code signs the person in.
 * Invited accounts are already confirmed: the invite code proved the address.
 */
export function createAuth(options: AuthOptions) {
  return betterAuth({
    database: prismaAdapter(options.prisma, { provider: 'postgresql' }),
    secret: options.secret,
    baseURL: options.baseURL,
    basePath: AUTH_BASE_PATH,
    trustedOrigins: options.trustedOrigins,
    user: { modelName: 'authUser' },
    session: {
      modelName: 'authSession',
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
    },
    account: {
      modelName: 'authAccount',
      // Apple and Google have checked the email, so signing in with one of
      // them reaches the existing account with that email, not a second one.
      accountLinking: { enabled: true, trustedProviders: ['apple', 'google'] },
    },
    socialProviders: socialProviders(options),
    verification: { modelName: 'authVerification' },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      autoSignIn: true,
      requireEmailVerification: true,
      password: { verify: verifyAnyPassword },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
    },
    advanced: {
      // AuthUser.id doubles as User.id, which is a Postgres uuid.
      database: { generateId: () => randomUUID() },
      // Better Auth's own per-path limits (3 sign-ins per 10 s, 3 code
      // requests a minute) tell visitors apart by this header, which Railway's
      // edge sets; X-Forwarded-For can be a chain of proxies (client-ip.ts).
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!options.limitCodeSends) return;
        // A server-side call (InviteMailer) has no request: no IP to count,
        // but the address still is.
        const ip = ctx.request
          ? clientIp(ctx.headers ?? new Headers(), undefined)
          : undefined;
        const verdict = await options.limitCodeSends({
          path: ctx.path,
          email: (ctx.body as { email?: unknown } | undefined)?.email,
          ip,
        });
        if (!verdict.allowed) {
          throw new APIError(
            'TOO_MANY_REQUESTS',
            {
              code: TOO_MANY_CODE_REQUESTS,
              message: 'Too many codes asked for. Wait a minute and try again.',
            },
            { 'Retry-After': String(verdict.retryAfterSeconds) },
          );
        }
      }),
    },
    plugins: [
      bearer(),
      emailOTP({
        otpLength: 6,
        expiresIn: INVITE_CODE_TTL_SECONDS,
        allowedAttempts: 3,
        overrideDefaultEmailVerification: true,
        async sendVerificationOTP({ email, otp, type }) {
          if (type === 'sign-in') await options.sendInviteCode(email, otp);
          if (type === 'email-verification') {
            await options.sendVerifyEmailCode(email, otp);
          }
        },
      }),
    ],
  });
}
