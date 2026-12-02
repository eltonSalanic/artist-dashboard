import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import {
  updateNotificationPreferenceSchema,
  type UpdateNotificationPreferenceDto,
} from '@artist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { BoardRoles } from '../common/board-roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { NotificationsService } from './notifications.service.js';

/** Own preferences only. Membership is the whole gate — there is nothing here
 * an admin should be able to change on someone else's behalf. */
@Controller('boards/:boardId/notification-preferences')
@BoardRoles('USER')
export class NotificationPreferencesController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  get(@Param('boardId') boardId: string, @CurrentUser() user: AuthUser) {
    return this.notifications.preferences(boardId, user.userId);
  }

  @Put()
  update(
    @Param('boardId') boardId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateNotificationPreferenceSchema))
    dto: UpdateNotificationPreferenceDto,
  ) {
    return this.notifications.setPreference(
      boardId,
      user.userId,
      dto.category,
      dto.enabled,
    );
  }
}
