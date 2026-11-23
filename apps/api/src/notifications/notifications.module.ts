import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DispatcherService } from './dispatcher.service';
import { NotificationPreferencesController } from './notifications.controller';
import { ResendWebhookController } from './resend-webhook.controller';
import { SuppressionsService } from './suppressions.service';
import { MAIL_TRANSPORT } from './mail/mail-transport';
import { NoopTransport } from './mail/noop.transport';
import { ResendTransport } from './mail/resend.transport';
import { SmtpTransport } from './mail/smtp.transport';
import { NotificationsService } from './notifications.service';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { PUSH_TRANSPORT } from './push/push-transport';
import { pushTransportFor } from './push/push-transport.factory';
import { ReminderDueJob } from './reminder-due.job';

/**
 * Global for the same reason ActivityModule is: most domain services queue a
 * notification as part of a mutation they already own, and making each one
 * import this would be noise.
 *
 * The mail transport here sends account email only (the sign-up code, invite
 * codes); notifications are push. It is chosen once: anywhere but production
 * the mail goes to Mailpit and physically cannot reach a real person.
 */
@Global()
@Module({
  controllers: [
    NotificationPreferencesController,
    ResendWebhookController,
    DevicesController,
  ],
  providers: [
    NotificationsService,
    DevicesService,
    SuppressionsService,
    DispatcherService,
    ReminderDueJob,
    {
      provide: MAIL_TRANSPORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const env = config.get<string>('NODE_ENV');
        if (env === 'test') return new NoopTransport();
        if (env === 'production') return new ResendTransport(config);
        return new SmtpTransport(config);
      },
    },
    {
      provide: PUSH_TRANSPORT,
      inject: [ConfigService],
      useFactory: pushTransportFor,
    },
  ],
  exports: [NotificationsService, DevicesService, MAIL_TRANSPORT],
})
export class NotificationsModule {}
