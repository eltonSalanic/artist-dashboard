import { Module } from '@nestjs/common';
import { FinanceCategoriesService } from './finance-categories.service.js';
import { FinancesController } from './finances.controller.js';
import { FinancesService } from './finances.service.js';

@Module({
  controllers: [FinancesController],
  providers: [FinancesService, FinanceCategoriesService],
})
export class FinancesModule {}
