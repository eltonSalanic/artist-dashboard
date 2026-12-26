import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  addFillInSchema,
  answerPollSchema,
  createPollSchema,
  linkPollEventSchema,
  pollQuerySchema,
  type AddFillInDto,
  type AnswerPollDto,
  type CreatePollDto,
  type LinkPollEventDto,
  type PollQueryDto,
} from '@artist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { BoardRoles } from '../common/board-roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PollsService } from './polls.service.js';

/**
 * Availability polls. Reading and answering are open to the band (the service
 * checks the caller was asked); everything else is ADMIN, which is what
 * `poll.manage` maps to in the shared permission map.
 */
@Controller('boards/:boardId/polls')
@BoardRoles('USER')
export class PollsController {
  constructor(private readonly polls: PollsService) {}

  @Get()
  list(
    @Param('boardId') boardId: string,
    @Query(new ZodValidationPipe(pollQuerySchema)) query: PollQueryDto,
  ) {
    return this.polls.list(boardId, query);
  }

  @Get(':pollId')
  findOne(@Param('boardId') boardId: string, @Param('pollId') pollId: string) {
    return this.polls.findOne(boardId, pollId);
  }

  @Post()
  @BoardRoles('ADMIN')
  create(
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(createPollSchema)) dto: CreatePollDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.polls.create(boardId, dto, user.userId);
  }

  @Put(':pollId/answer')
  answer(
    @Param('boardId') boardId: string,
    @Param('pollId') pollId: string,
    @Body(new ZodValidationPipe(answerPollSchema)) dto: AnswerPollDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.polls.answer(boardId, pollId, dto, user.userId);
  }

  @Post(':pollId/fill-ins')
  @BoardRoles('ADMIN')
  addFillIn(
    @Param('boardId') boardId: string,
    @Param('pollId') pollId: string,
    @Body(new ZodValidationPipe(addFillInSchema)) dto: AddFillInDto,
  ) {
    return this.polls.addFillIn(boardId, pollId, dto.name);
  }

  @Get(':pollId/fill-ins/:inviteeId/link')
  @BoardRoles('ADMIN')
  fillInLink(
    @Param('boardId') boardId: string,
    @Param('pollId') pollId: string,
    @Param('inviteeId') inviteeId: string,
  ) {
    return this.polls.fillInLink(boardId, pollId, inviteeId);
  }

  @Delete(':pollId/fill-ins/:inviteeId')
  @BoardRoles('ADMIN')
  removeFillIn(
    @Param('boardId') boardId: string,
    @Param('pollId') pollId: string,
    @Param('inviteeId') inviteeId: string,
  ) {
    return this.polls.removeFillIn(boardId, pollId, inviteeId);
  }

  @Post(':pollId/nudge')
  @BoardRoles('ADMIN')
  nudge(
    @Param('boardId') boardId: string,
    @Param('pollId') pollId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.polls.nudge(boardId, pollId, user.userId);
  }

  @Post(':pollId/close')
  @BoardRoles('ADMIN')
  close(@Param('boardId') boardId: string, @Param('pollId') pollId: string) {
    return this.polls.close(boardId, pollId);
  }

  @Post(':pollId/reopen')
  @BoardRoles('ADMIN')
  reopen(@Param('boardId') boardId: string, @Param('pollId') pollId: string) {
    return this.polls.reopen(boardId, pollId);
  }

  @Put(':pollId/event')
  @BoardRoles('ADMIN')
  linkEvent(
    @Param('boardId') boardId: string,
    @Param('pollId') pollId: string,
    @Body(new ZodValidationPipe(linkPollEventSchema)) dto: LinkPollEventDto,
  ) {
    return this.polls.linkEvent(boardId, pollId, dto.eventId);
  }

  @Delete(':pollId')
  @BoardRoles('ADMIN')
  remove(@Param('boardId') boardId: string, @Param('pollId') pollId: string) {
    return this.polls.remove(boardId, pollId);
  }
}
