import { Module } from '@nestjs/common';
import { BrokerageCalculatorService } from './services/brokerage-calculator.service';

@Module({
  providers: [BrokerageCalculatorService],
  exports: [BrokerageCalculatorService],
})
export class CommonModule {}
