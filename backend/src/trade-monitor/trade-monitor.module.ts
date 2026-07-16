import { Module } from '@nestjs/common';
import { TradeMonitorService } from './trade-monitor.service';
import { SimulationModule } from '../simulation/simulation.module';
import { MarketModule } from '../market/market.module';

@Module({
  imports: [SimulationModule, MarketModule],
  providers: [TradeMonitorService],
  exports: [TradeMonitorService],
})
export class TradeMonitorModule {}
