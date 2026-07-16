import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { MarketModule } from '../market/market.module';
import { AiAnalysisModule } from '../ai-analysis/ai-analysis.module';
import { SimulationModule } from '../simulation/simulation.module';
import { AnalysisModule } from '../analysis/analysis.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    MarketModule,
    AiAnalysisModule,
    SimulationModule,
    AnalysisModule,
    SettingsModule,
  ],
  providers: [DashboardService],
  controllers: [DashboardController],
  exports: [DashboardService],
})
export class DashboardModule {}
