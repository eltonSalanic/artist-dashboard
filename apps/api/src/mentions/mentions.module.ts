import { Module } from '@nestjs/common';
import {
  CrossBoardMentionsController,
  MentionsController,
} from './mentions.controller.js';
import { MentionsService } from './mentions.service.js';
import { UserBoardsGuard } from '../common/user-boards.guard.js';

@Module({
  controllers: [MentionsController, CrossBoardMentionsController],
  providers: [MentionsService, UserBoardsGuard],
  exports: [MentionsService],
})
export class MentionsModule {}
