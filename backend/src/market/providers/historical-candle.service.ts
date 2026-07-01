import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { CandleDto } from '../../common/dtos/market.dto';
import { createUpstoxConfig } from './upstox.config';

@Injectable()
export class HistoricalCandleService {
  private readonly logger = new Logger(HistoricalCandleService.name);
  private readonly config = createUpstoxConfig(this.configService);

  constructor(private readonly configService: ConfigService) {}

  async getHistoricalCandles(symbol: string, count = 100): Promise<CandleDto[]> {
    this.logger.log(`Historical API called for ${symbol}`);

    const defaultUrl = `https://api.upstox.com/v3/historical-candle/intraday/${encodeURIComponent(
      symbol,
    )}/minutes/1`;
    const url = this.config.historicalCandleUrl || defaultUrl;

    try {
      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${this.config.accessToken}`,
        },
        timeout: 15000,
      });

      const candles = Array.isArray(response.data?.data?.candles)
        ? response.data.data.candles
        : [];

      const mapped: CandleDto[] = candles
        .slice(0, count)
        .map((candle: any) => ({
          symbol,
          timestamp: Number(candle[0]) || Date.now(),
          open: Number(candle[1]) || 0,
          high: Number(candle[2]) || 0,
          low: Number(candle[3]) || 0,
          close: Number(candle[4]) || 0,
          volume: Number(candle[5]) || 0,
        }))
        .sort((a, b) => a.timestamp - b.timestamp);

      this.logger.log(`Historical API success for ${symbol}: ${mapped.length} candles`);
      return mapped;
    } catch (error: any) {
      this.logger.error(`Historical API failed for ${symbol}`, error?.message || error);
      throw error;
    }
  }
}
