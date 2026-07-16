import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MarketService } from './market.service';
import { MarketController } from './market.controller';
import { UpstoxAuthService } from './providers/upstox-auth.service';
import { HistoricalCandleService } from './providers/historical-candle.service';
import { UpstoxMarketDataProvider } from './providers/upstox-market-data.provider';
import { MarketStateService } from './market-state.service';
import { MarketGateway } from './market.gateway';

@Module({
  imports: [ConfigModule],
  providers: [
    MarketService,
    MarketStateService,
    MarketGateway,
    UpstoxAuthService,
    HistoricalCandleService,
    UpstoxMarketDataProvider,
  ],
  controllers: [MarketController],
  exports: [MarketService, MarketStateService, HistoricalCandleService],
})
export class MarketModule {}
