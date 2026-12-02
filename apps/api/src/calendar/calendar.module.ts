import { Module } from '@nestjs/common';
import {
  CalendarController,
  CrossBoardCalendarController,
} from './calendar.controller.js';
import { CalendarService } from './calendar.service.js';
import { UserBoardsGuard } from '../common/user-boards.guard.js';

@Module({
  controllers: [CalendarController, CrossBoardCalendarController],
  // UserBoardsGuard resolves PrismaService from the global PrismaModule even
  // when referenced only by @UseGuards, but registering it here keeps that
  // true through refactors rather than by luck.
  providers: [CalendarService, UserBoardsGuard],
})
export class CalendarModule {}
