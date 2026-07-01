import { Module } from '@nestjs/common';
import { AnalysisOrchestrator } from './analysis.orchestrator';
import { AnalysisController } from './analysis.controller';
import { MarketModule } from '../market/market.module';
import { CandleModule } from '../candle/candle.module';
import { IndicatorModule } from '../indicator/indicator.module';
import { AiAnalysisModule } from '../ai-analysis/ai-analysis.module';
import { SimulationModule } from '../simulation/simulation.module';
import { TradeMonitorModule } from '../trade-monitor/trade-monitor.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    MarketModule,
    CandleModule,
    IndicatorModule,
    AiAnalysisModule,
    SimulationModule,
    TradeMonitorModule,
    SettingsModule,
  ],
  providers: [AnalysisOrchestrator],
  controllers: [AnalysisController],
  exports: [AnalysisOrchestrator],
})
export class AnalysisModule {}
