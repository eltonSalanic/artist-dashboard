import { Module } from '@nestjs/common';
import { FillInsController } from './fill-ins.controller.js';
import { PollsController } from './polls.controller.js';
import { PollsService } from './polls.service.js';

@Module({
  controllers: [PollsController, FillInsController],
  providers: [PollsService],
})
export class PollsModule {}
