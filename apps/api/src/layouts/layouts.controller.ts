import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import {
  updateLayoutSchema,
  updateMobileLayoutSchema,
  type UpdateLayoutDto,
  type UpdateMobileLayoutDto,
} from '@artist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { BoardRoles } from '../common/board-roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LayoutsService } from './layouts.service.js';

@Controller('boards/:boardId')
export class LayoutsController {
  constructor(private readonly layouts: LayoutsService) {}

  @Get('layout')
  @BoardRoles('USER')
  get(@Param('boardId') boardId: string, @CurrentUser() user: AuthUser) {
    return this.layouts.getForUser(boardId, user.userId);
  }

  @Put('layout')
  @BoardRoles('USER')
  update(
    @Param('boardId') boardId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateLayoutSchema)) dto: UpdateLayoutDto,
  ) {
    return this.layouts.saveForUser(boardId, user.userId, dto);
  }

  @Delete('layout')
  @BoardRoles('USER')
  reset(@Param('boardId') boardId: string, @CurrentUser() user: AuthUser) {
    return this.layouts.resetForUser(boardId, user.userId);
  }

  @Get('mobile-layout')
  @BoardRoles('USER')
  getMobile(@Param('boardId') boardId: string, @CurrentUser() user: AuthUser) {
    return this.layouts.getMobileForUser(boardId, user.userId);
  }

  @Put('mobile-layout')
  @BoardRoles('USER')
  updateMobile(
    @Param('boardId') boardId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateMobileLayoutSchema))
    dto: UpdateMobileLayoutDto,
  ) {
    return this.layouts.saveMobileForUser(boardId, user.userId, dto);
  }

  @Delete('mobile-layout')
  @BoardRoles('USER')
  resetMobile(
    @Param('boardId') boardId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.layouts.resetMobileForUser(boardId, user.userId);
  }

  @Put('default-layout')
  @BoardRoles('ADMIN')
  updateDefault(
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(updateLayoutSchema)) dto: UpdateLayoutDto,
  ) {
    return this.layouts.saveDefault(boardId, dto);
  }
}
