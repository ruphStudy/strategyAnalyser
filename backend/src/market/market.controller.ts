import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { MarketService } from './market.service';

@Controller('market')
export class MarketController {
  constructor(private readonly marketService: MarketService) {}

  @Get('current-symbol')
  getCurrentSymbol(): { symbol: string } {
    return { symbol: this.marketService.getCurrentSymbol() };
  }

  @Get('status')
  getStatus(): { connected: boolean; symbol: string } {
    return {
      connected: this.marketService.isMarketConnected(),
      symbol: this.marketService.getCurrentSymbol(),
    };
  }

  @Post('switch-symbol/:symbol')
  async switchSymbol(@Param('symbol') symbol: string): Promise<{ message: string }> {
    await this.marketService.switchSymbol(symbol);
    return { message: `Switched to ${symbol}` };
  }

  @Get('historical-candles/:symbol')
  async getHistoricalCandles(
    @Param('symbol') symbol: string,
  ): Promise<any[]> {
    return this.marketService.getHistoricalCandles(symbol, 100);
  }

  @Get('ticks/:symbol')
  async getLatestTicks(@Param('symbol') symbol: string): Promise<any[]> {
    return this.marketService.getLatestTicks(symbol, 100);
  }
}
