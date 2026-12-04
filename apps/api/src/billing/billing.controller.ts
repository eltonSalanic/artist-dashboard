import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { updateSupportSchema, type UpdateSupportDto } from '@artist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BillingService } from './billing.service.js';

/** Your support for Band Wall: pay what you want (docs/billing.md). */
@Controller('me/support')
export class MySupportController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.billing.getMine(user.userId);
  }

  /** "Your support": every tip and month paid, newest first. */
  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.billing.history(user.userId);
  }

  /** Right after buying: check with RevenueCat rather than wait for its webhook. */
  @Post('sync')
  sync(@CurrentUser() user: AuthUser) {
    return this.billing.syncFromRevenueCat(user.userId);
  }

  /** The Thanks list: whether you're on it, and as what. */
  @Patch()
  update(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateSupportSchema)) dto: UpdateSupportDto,
  ) {
    return this.billing.update(user.userId, dto);
  }

  /** The "Just kidding" welcome was shown. */
  @Post('intro-seen')
  introSeen(@CurrentUser() user: AuthUser) {
    return this.billing.markIntroSeen(user.userId);
  }
}

/** The Thanks list on the home page: supporters who asked to be named. */
@Controller('supporters')
export class SupportersController {
  constructor(private readonly billing: BillingService) {}

  @Get('thanks')
  thanks() {
    return this.billing.thanks();
  }
}
