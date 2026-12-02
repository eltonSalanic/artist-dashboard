import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SentryModule } from '@sentry/nestjs/setup';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { RequestContextMiddleware } from './common/request-context.middleware.js';
import { validateEnv } from './config/env.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthController } from './health/health.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { SessionAuthGuard } from './auth/session-auth.guard.js';
import { BoardRolesGuard } from './common/board-roles.guard.js';
import { UsersModule } from './users/users.module.js';
import { BoardsModule } from './boards/boards.module.js';
import { InvitesModule } from './invites/invites.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { StatusesModule } from './statuses/statuses.module.js';
import { ShowStatusesModule } from './show-statuses/show-statuses.module.js';
import { LayoutsModule } from './layouts/layouts.module.js';
import { GoalsModule } from './goals/goals.module.js';
import { EventsModule } from './events/events.module.js';
import { FocusModule } from './focus/focus.module.js';
import { RemindersModule } from './reminders/reminders.module.js';
import { CalendarModule } from './calendar/calendar.module.js';
import { ArchiveModule } from './archive/archive.module.js';
import { ActivityModule } from './activity/activity.module.js';
import { CommentsModule } from './comments/comments.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { MentionsModule } from './mentions/mentions.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { NotesModule } from './notes/notes.module.js';
import { LinksModule } from './links/links.module.js';
import { FinancesModule } from './finances/finances.module.js';
import { BillingModule } from './billing/billing.module.js';
import { SubscriptionGuard } from './billing/subscription.guard.js';

@Module({
  imports: [
    // First, so every request runs in its own Sentry scope with breadcrumbs.
    // Reporting itself stays in AllExceptionsFilter (via reportError), which
    // decides what counts as unexpected.
    SentryModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Drives the notification dispatcher and the wall-clock email jobs.
    ScheduleModule.forRoot(),
    PrismaModule,
    // Global, and imported early so every domain module can log to the feed.
    ActivityModule,
    // Global for the same reason — domain services queue mail inline.
    NotificationsModule,
    // Global: every board route's subscription check reads it.
    BillingModule,
    AuthModule,
    UsersModule,
    BoardsModule,
    InvitesModule,
    TasksModule,
    StatusesModule,
    ShowStatusesModule,
    LayoutsModule,
    GoalsModule,
    EventsModule,
    FocusModule,
    RemindersModule,
    NotesModule,
    LinksModule,
    CalendarModule,
    ArchiveModule,
    CommentsModule,
    AttachmentsModule,
    MentionsModule,
    FinancesModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: authentication must populate request.user before the
    // board-role guard reads it, and membership is checked before the
    // subscription, so a stranger gets a 404 rather than learning the board
    // is unpaid.
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: BoardRolesGuard },
    { provide: APP_GUARD, useClass: SubscriptionGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('{*splat}');
  }
}
