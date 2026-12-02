import { Module } from '@nestjs/common';
import { FinanceCategoriesService } from './finance-categories.service';
import { FinancesController } from './finances.controller';
import { FinancesService } from './finances.service';

@Module({
  controllers: [FinancesController],
  providers: [FinancesService, FinanceCategoriesService],
})
export class FinancesModule {}
