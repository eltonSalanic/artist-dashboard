import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsService } from './attachments.service.js';

@Module({
  imports: [StorageModule],
  controllers: [AttachmentsController],
  providers: [AttachmentsService],
  // Boards, tasks, events and comments purge deleted objects through
  // StorageService, which they get by importing this module.
  exports: [StorageModule],
})
export class AttachmentsModule {}
