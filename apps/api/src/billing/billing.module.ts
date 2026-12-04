import { Module } from '@nestjs/common';
import {
  MySupportController,
  SupportersController,
} from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { RevenueCatWebhookController } from './revenuecat-webhook.controller.js';

/** Pay what you want: your support, the Thanks list, RevenueCat's webhook. */
@Module({
  controllers: [
    MySupportController,
    SupportersController,
    RevenueCatWebhookController,
  ],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
