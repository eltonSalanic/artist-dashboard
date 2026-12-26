import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  eventFillInSchema,
  setEventPersonSchema,
  type BoardRole,
  type EventFillInDto,
  type SetEventPersonDto,
} from '@artist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { BoardRoles } from '../common/board-roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  EventPeopleService,
  type PeopleActor,
} from './event-people.service.js';

interface RequestWithMembership {
  membership: { role: BoardRole };
}

const actorOf = (user: AuthUser, req: RequestWithMembership): PeopleActor => ({
  userId: user.userId,
  role: req.membership.role,
});

/**
 * Who can go to an event. Any member reaches these routes; the service checks
 * `event.people` for anything beyond saying it for yourself.
 */
@Controller('boards/:boardId/events/:eventId/people')
@BoardRoles('USER')
export class EventPeopleController {
  constructor(private readonly people: EventPeopleService) {}

  @Get()
  list(@Param('boardId') boardId: string, @Param('eventId') eventId: string) {
    return this.people.list(boardId, eventId);
  }

  @Put()
  set(
    @Param('boardId') boardId: string,
    @Param('eventId') eventId: string,
    @Body(new ZodValidationPipe(setEventPersonSchema)) dto: SetEventPersonDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithMembership,
  ) {
    return this.people.setStatus(boardId, eventId, actorOf(user, req), dto);
  }

  @Post('fill-ins')
  addFillIn(
    @Param('boardId') boardId: string,
    @Param('eventId') eventId: string,
    @Body(new ZodValidationPipe(eventFillInSchema)) dto: EventFillInDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithMembership,
  ) {
    return this.people.addFillIn(
      boardId,
      eventId,
      actorOf(user, req),
      dto.name,
    );
  }

  /** `?name=`: fill-ins on an event are known by name. */
  @Delete('fill-ins')
  removeFillIn(
    @Param('boardId') boardId: string,
    @Param('eventId') eventId: string,
    @Query(new ZodValidationPipe(eventFillInSchema)) dto: EventFillInDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithMembership,
  ) {
    return this.people.removeFillIn(
      boardId,
      eventId,
      actorOf(user, req),
      dto.name,
    );
  }
}
