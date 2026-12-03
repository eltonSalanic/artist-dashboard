import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

@Module({
  // For TasksService: deleting an event can take its linked tasks with it.
  // For StorageService: and always takes its own files.
  imports: [TasksModule, AttachmentsModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
