import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { CandleDto } from '../../common/dtos/market.dto';
import { createUpstoxConfig } from './upstox.config';

const DEFAULT_UPSTOX_INTRADAY_CANDLE_UNIT = 'minutes';
const DEFAULT_UPSTOX_INTRADAY_CANDLE_INTERVAL = '1';
const DEFAULT_UPSTOX_HISTORICAL_UNIT = 'days';

@Injectable()
export class HistoricalCandleService {
  private readonly logger = new Logger(HistoricalCandleService.name);
  private readonly config = createUpstoxConfig(this.configService);

  constructor(private readonly configService: ConfigService) {}

  async getHistoricalCandlesForPeriod(
    symbol: string,
    timeframe: string,
    historicalPeriodDays: number,
  ): Promise<CandleDto[]> {
    this.assertInstrumentKey(symbol);

    const { unit, interval } = this.parseTimeframe(timeframe);
    const toDate = new Date();
    const fromDate = new Date(toDate.getTime() - historicalPeriodDays * 24 * 60 * 60 * 1000);
    const url = `https://api.upstox.com/v3/historical-candle/${encodeURIComponent(
      symbol,
    )}/${unit}/${interval}/${this.formatDate(toDate)}/${this.formatDate(fromDate)}`;

    try {
      const response = await axios.get(url, {
        headers: {
          'Authorization': `Bearer ${this.config.accessToken}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        timeout: 20000,
      });

      const candles = Array.isArray(response.data?.data?.candles)
        ? response.data.data.candles
        : [];

      const mapped = this.mapUpstoxCandles(symbol, candles);
      this.logger.log(`Historical period API success for ${symbol}: ${mapped.length} candles`);
      return mapped;
    } catch (error: any) {
      this.logger.error(`Historical period API failed for ${symbol}`, error?.message || error);
      throw error;
    }
  }

  async getHistoricalCandles(symbol: string, count = 100): Promise<CandleDto[]> {
    this.assertInstrumentKey(symbol);
    this.logger.log(`Historical API called for ${symbol}`);

    const unit = this.configService.get<string>('UPSTOX_INTRADAY_CANDLE_UNIT') || DEFAULT_UPSTOX_INTRADAY_CANDLE_UNIT;
    const interval = this.configService.get<string>('UPSTOX_INTRADAY_CANDLE_INTERVAL') || DEFAULT_UPSTOX_INTRADAY_CANDLE_INTERVAL;
    const url = `https://api.upstox.com/v3/historical-candle/intraday/${encodeURIComponent(
      symbol,
    )}/${unit}/${interval}`;

    try {
      const response = await axios.get(url, {
        headers: {
          'Authorization': `Bearer ${this.config.accessToken}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      });

      const candles = Array.isArray(response.data?.data?.candles)
        ? response.data.data.candles
        : [];

      const mapped = this.mapUpstoxCandles(symbol, candles.slice(0, count));

      this.logger.log(`Historical API success for ${symbol}: ${mapped.length} candles`);
      return mapped;
    } catch (error: any) {
      this.logger.error(`Historical API failed for ${symbol}`, error?.message || error);
      throw error;
    }
  }

  private assertInstrumentKey(symbol: string): void {
    if (!symbol.includes('|')) {
      throw new Error(
        `Upstox V3 historical candles require an instrument key such as NSE_EQ|INE848E01016, received '${symbol}'`,
      );
    }
  }

  private mapUpstoxCandles(symbol: string, candles: any[]): CandleDto[] {
    return candles
      .map((candle: any) => {
        const numericTimestamp = Number(candle[0]);
        const parsedTimestamp = Number.isFinite(numericTimestamp)
          ? numericTimestamp
          : Date.parse(candle[0]);

        return {
          symbol,
          timestamp: Number.isFinite(parsedTimestamp) ? parsedTimestamp : Date.now(),
          open: Number(candle[1]) || 0,
          high: Number(candle[2]) || 0,
          low: Number(candle[3]) || 0,
          close: Number(candle[4]) || 0,
          volume: Number(candle[5]) || 0,
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  private parseTimeframe(timeframe: string): { unit: string; interval: string } {
    const normalized = timeframe.toLowerCase().trim();
    const match = normalized.match(/^(\d+)\s*(minute|minutes|min|hour|hours|day|days)$/);
    if (!match) {
      return { unit: DEFAULT_UPSTOX_HISTORICAL_UNIT, interval: '1' };
    }

    const interval = match[1];
    const unitValue = match[2];
    if (unitValue.startsWith('min')) return { unit: 'minutes', interval };
    if (unitValue.startsWith('hour')) return { unit: 'hours', interval };
    return { unit: 'days', interval };
  }

  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}
