import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  setPasswordSchema,
  updateProfileSchema,
  type SetPasswordDto,
  type UpdateProfileDto,
} from '@artist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { BETTER_AUTH, type Auth } from '../auth/auth.tokens.js';
import { toHeaders } from '../auth/session-auth.guard.js';
import type { AuthedRequest } from '../common/authed-request.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { UsersService } from './users.service.js';
import { AccountDeletionService } from './account-deletion.service.js';

@Controller('me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly deletion: AccountDeletionService,
    @Inject(BETTER_AUTH) private readonly auth: Auth,
  ) {}

  @Post('bootstrap')
  bootstrap(@CurrentUser() user: AuthUser) {
    return this.users.bootstrap(user);
  }

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user);
  }

  /** Your name, as bandmates see it. */
  @Patch()
  @HttpCode(204)
  async updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileDto,
  ): Promise<void> {
    await this.users.updateProfile(user, dto);
  }

  /**
   * Deletes your account for good. A 409 `OWNS_SHARED_BANDS` lists the bands
   * you own with other people in them, to hand over or delete first. Not a
   * band route, so a locked band never stands in the way.
   */
  @Delete()
  @HttpCode(204)
  async deleteAccount(@CurrentUser() user: AuthUser): Promise<void> {
    await this.deletion.deleteAccount(user);
  }

  /**
   * Sets a first password for someone who joined with an invite code. Better
   * Auth only allows this server-side, and only for an account that has no
   * password yet; it answers anything else with a 400 we pass on.
   */
  @Post('password')
  @HttpCode(204)
  async setPassword(
    @Req() request: AuthedRequest,
    @Body(new ZodValidationPipe(setPasswordSchema)) dto: SetPasswordDto,
  ): Promise<void> {
    await this.auth.api.setPassword({
      body: { newPassword: dto.password },
      headers: toHeaders(request.headers),
    });
  }
}
