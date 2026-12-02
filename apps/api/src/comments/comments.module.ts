import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { CommentsController } from './comments.controller.js';
import { CommentsService } from './comments.service.js';

@Module({
  imports: [AttachmentsModule],
  controllers: [CommentsController],
  providers: [CommentsService],
})
export class CommentsModule {}
