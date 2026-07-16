import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IndicatorModule } from '../indicator/indicator.module';
import { MarketModule } from '../market/market.module';
import { BacktestResult, BacktestResultSchema } from './schemas/backtest-result.schema';
import { GeneratedStrategy, GeneratedStrategySchema } from './schemas/generated-strategy.schema';
import { StrategyLibrary, StrategyLibrarySchema } from './schemas/strategy-library.schema';
import { StrategyResearchJob, StrategyResearchJobSchema } from './schemas/strategy-research-job.schema';
import { StrategyResearchController } from './strategy-research.controller';
import { StrategyResearchService } from './strategy-research.service';

@Module({
  imports: [
    IndicatorModule,
    MarketModule,
    MongooseModule.forFeature([
      { name: StrategyResearchJob.name, schema: StrategyResearchJobSchema },
      { name: GeneratedStrategy.name, schema: GeneratedStrategySchema },
      { name: BacktestResult.name, schema: BacktestResultSchema },
      { name: StrategyLibrary.name, schema: StrategyLibrarySchema },
    ]),
  ],
  controllers: [StrategyResearchController],
  providers: [StrategyResearchService],
  exports: [StrategyResearchService],
})
export class StrategyResearchModule {}