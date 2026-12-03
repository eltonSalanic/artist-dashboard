import { Module } from '@nestjs/common';
import { ShowStatusesController } from './show-statuses.controller.js';
import { ShowStatusesService } from './show-statuses.service.js';

@Module({
  controllers: [ShowStatusesController],
  providers: [ShowStatusesService],
})
export class ShowStatusesModule {}
