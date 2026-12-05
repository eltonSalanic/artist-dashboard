import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DispatcherService } from './dispatcher.service.js';
import { NotificationPreferencesController } from './notifications.controller.js';
import { ResendWebhookController } from './resend-webhook.controller.js';
import { SuppressionsService } from './suppressions.service.js';
import { MAIL_TRANSPORT } from './mail/mail-transport.js';
import { NoopTransport } from './mail/noop.transport.js';
import { ResendTransport } from './mail/resend.transport.js';
import { SmtpTransport } from './mail/smtp.transport.js';
import { NotificationsService } from './notifications.service.js';
import { DevicesController } from './devices.controller.js';
import { DevicesService } from './devices.service.js';
import { PUSH_TRANSPORT } from './push/push-transport.js';
import { pushTransportFor } from './push/push-transport.factory.js';
import { ReminderDueJob } from './reminder-due.job.js';
import { PushReceiptsJob } from './push-receipts.job.js';
import { NotificationCleanupJob } from './notification-cleanup.job.js';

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
    PushReceiptsJob,
    NotificationCleanupJob,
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
