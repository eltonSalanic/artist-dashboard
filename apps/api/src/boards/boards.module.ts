import { Module } from '@nestjs/common';
import { BoardsController } from './boards.controller.js';
import { BoardsService } from './boards.service.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';

@Module({
  imports: [AttachmentsModule],
  controllers: [BoardsController],
  providers: [BoardsService],
})
export class BoardsModule {}
