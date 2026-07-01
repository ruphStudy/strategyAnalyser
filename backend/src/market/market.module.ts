import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MarketService } from './market.service';
import { MarketController } from './market.controller';
import { MarketTick, MarketTickSchema } from './schemas/market-tick.schema';
import { UpstoxAuthService } from './providers/upstox-auth.service';
import { HistoricalCandleService } from './providers/historical-candle.service';
import { UpstoxMarketDataProvider } from './providers/upstox-market-data.provider';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: MarketTick.name, schema: MarketTickSchema },
    ]),
  ],
  providers: [
    MarketService,
    UpstoxAuthService,
    HistoricalCandleService,
    UpstoxMarketDataProvider,
  ],
  controllers: [MarketController],
  exports: [MarketService],
})
export class MarketModule {}
