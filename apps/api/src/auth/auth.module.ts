import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerStorage } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service.js';
import { InviteCodeMail } from '../invites/invite-code.mail.js';
import { createAuth } from './better-auth.js';
import { CodeSendLimiter } from './code-send-limiter.js';
import { VerifyEmailMail } from './verify-email.mail.js';
import { BETTER_AUTH } from './auth.tokens.js';

/**
 * Global so the guard, the invite mailer and `main.ts` (which mounts the auth
 * routes) all reach the same instance.
 */
@Global()
@Module({
  providers: [
    InviteCodeMail,
    VerifyEmailMail,
    {
      provide: BETTER_AUTH,
      inject: [
        PrismaService,
        ConfigService,
        InviteCodeMail,
        VerifyEmailMail,
        ThrottlerStorage,
      ],
      useFactory: (
        prisma: PrismaService,
        config: ConfigService,
        inviteMail: InviteCodeMail,
        verifyMail: VerifyEmailMail,
        throttlerStorage: ThrottlerStorage,
      ) => {
        const webUrl = config.get<string>('WEB_URL') ?? 'http://localhost:3000';
        const codeLimiter = new CodeSendLimiter(
          throttlerStorage,
          async (email) => {
            const user = await prisma.authUser.findUnique({
              where: { email },
              select: { emailVerified: true },
            });
            return !!user && !user.emailVerified;
          },
        );
        return createAuth({
          prisma,
          secret: config.getOrThrow<string>('BETTER_AUTH_SECRET'),
          baseURL: config.get<string>('API_URL') ?? 'http://localhost:3001',
          trustedOrigins: [webUrl],
          sendInviteCode: (email, code) => inviteMail.send(email, code),
          sendVerifyEmailCode: (email, code) => verifyMail.send(email, code),
          limitCodeSends: (attempt) => codeLimiter.check(attempt),
          apple: {
            bundleId:
              config.get<string>('APPLE_BUNDLE_ID') ?? 'com.bandwall.app',
            serviceId: config.get<string>('APPLE_SERVICE_ID') || undefined,
          },
          google: {
            clientIds: splitList(config.get<string>('GOOGLE_CLIENT_IDS')),
          },
        });
      },
    },
  ],
  exports: [BETTER_AUTH],
})
export class AuthModule {}

/** A comma-separated env var as a list, blanks dropped. */
function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}
