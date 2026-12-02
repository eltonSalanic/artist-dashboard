import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';

@Module({
  imports: [AttachmentsModule],
  controllers: [UsersController],
  providers: [UsersService, AccountDeletionService],
  exports: [UsersService],
})
export class UsersModule {}
