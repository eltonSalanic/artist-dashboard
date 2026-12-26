import { Module } from '@nestjs/common';
import { EventPeopleController } from './event-people.controller.js';
import { EventPeopleService } from './event-people.service.js';
import { FillInsController } from './fill-ins.controller.js';
import { PollsController } from './polls.controller.js';
import { PollsService } from './polls.service.js';

@Module({
  controllers: [PollsController, FillInsController, EventPeopleController],
  providers: [PollsService, EventPeopleService],
})
export class PollsModule {}
