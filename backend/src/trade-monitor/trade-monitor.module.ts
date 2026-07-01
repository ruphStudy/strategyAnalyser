import { Module } from '@nestjs/common';
import { TradeMonitorService } from './trade-monitor.service';
import { SimulationModule } from '../simulation/simulation.module';

@Module({
  imports: [SimulationModule],
  providers: [TradeMonitorService],
  exports: [TradeMonitorService],
})
export class TradeMonitorModule {}
