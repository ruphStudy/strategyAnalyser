import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { MarketModule } from '../market/market.module';
import { CandleModule } from '../candle/candle.module';
import { IndicatorModule } from '../indicator/indicator.module';
import { AiAnalysisModule } from '../ai-analysis/ai-analysis.module';
import { SimulationModule } from '../simulation/simulation.module';
import { AnalysisModule } from '../analysis/analysis.module';

@Module({
  imports: [
    MarketModule,
    CandleModule,
    IndicatorModule,
    AiAnalysisModule,
    SimulationModule,
    AnalysisModule,
  ],
  providers: [DashboardService],
  controllers: [DashboardController],
  exports: [DashboardService],
})
export class DashboardModule {}
