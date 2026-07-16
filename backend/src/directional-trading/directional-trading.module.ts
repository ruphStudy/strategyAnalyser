import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MarketModule } from '../market/market.module';
import { IndicatorModule } from '../indicator/indicator.module';
import { AiAnalysisModule } from '../ai-analysis/ai-analysis.module';
import { CommonModule } from '../common/common.module';
import { DirectionalTradingController } from './directional-trading.controller';
import { DirectionalTradingService } from './directional-trading.service';
import { DirectionalTrade, DirectionalTradeSchema } from './schemas/directional-trade.schema';
import { DirectionalSignal, DirectionalSignalSchema } from './schemas/directional-signal.schema';
import { DirectionalSettings, DirectionalSettingsSchema } from './schemas/directional-settings.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DirectionalTrade.name, schema: DirectionalTradeSchema },
      { name: DirectionalSignal.name, schema: DirectionalSignalSchema },
      { name: DirectionalSettings.name, schema: DirectionalSettingsSchema },
    ]),
    MarketModule,
    IndicatorModule,
    AiAnalysisModule,
    CommonModule,
  ],
  controllers: [DirectionalTradingController],
  providers: [DirectionalTradingService],
  exports: [DirectionalTradingService],
})
export class DirectionalTradingModule {}
