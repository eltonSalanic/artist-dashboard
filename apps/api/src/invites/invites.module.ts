import { Module } from '@nestjs/common';
import { InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';
import { InviteMailer } from './invite-mailer.service.js';

@Module({
  controllers: [InvitesController],
  providers: [InvitesService, InviteMailer],
})
export class InvitesModule {}
