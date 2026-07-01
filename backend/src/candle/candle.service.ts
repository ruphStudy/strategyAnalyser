import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Candle, CandleDocument } from './schemas/candle.schema';
import { MarketTickDto, CandleDto } from '../common/dtos/market.dto';

@Injectable()
export class CandleService {
  private logger = new Logger('CandleService');
  private candleBuffer: Map<string, CandleData> = new Map();
  private lastCandleTime: Map<string, number> = new Map();

  constructor(
    @InjectModel(Candle.name)
    private candleModel: Model<CandleDocument>,
  ) {}

  async processTick(tick: MarketTickDto): Promise<void> {
    const symbol = tick.symbol;
    const candleTime = this.getCandleTime(tick.timestamp);

    // Check if we need to save the previous candle
    const lastTime = this.lastCandleTime.get(symbol);
    if (lastTime && lastTime < candleTime) {
      await this.saveCandle(symbol);
    }

    // Update or create candle buffer entry
    let candleData = this.candleBuffer.get(symbol);
    if (!candleData || candleData.time !== candleTime) {
      candleData = {
        symbol,
        time: candleTime,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volume: tick.volume,
      };
    } else {
      candleData.high = Math.max(candleData.high, tick.price);
      candleData.low = Math.min(candleData.low, tick.price);
      candleData.close = tick.price;
      candleData.volume += tick.volume;
    }

    this.candleBuffer.set(symbol, candleData);
    this.lastCandleTime.set(symbol, candleTime);
  }

  private getCandleTime(timestamp: number): number {
    // Round down to the nearest minute
    return Math.floor(timestamp / 60000) * 60000;
  }

  private async saveCandle(symbol: string): Promise<void> {
    const candleData = this.candleBuffer.get(symbol);
    if (!candleData) {
      return;
    }

    try {
      await this.candleModel.create({
        symbol,
        timestamp: new Date(candleData.time),
        open: candleData.open,
        high: candleData.high,
        low: candleData.low,
        close: candleData.close,
        volume: candleData.volume,
      });
      this.logger.debug(`Saved candle for ${symbol}`);
    } catch (error) {
      this.logger.error(`Failed to save candle for ${symbol}`, error);
    }
  }

  async getCurrentCandle(symbol: string): Promise<CandleDto | null> {
    const candleData = this.candleBuffer.get(symbol);
    if (!candleData) {
      return null;
    }

    return {
      symbol,
      timestamp: candleData.time,
      open: candleData.open,
      high: candleData.high,
      low: candleData.low,
      close: candleData.close,
      volume: candleData.volume,
    };
  }

  async getHistoricalCandles(
    symbol: string,
    limit: number = 100,
  ): Promise<CandleDto[]> {
    const candles = await this.candleModel
      .find({ symbol })
      .sort({ timestamp: -1 })
      .limit(limit)
      .exec();

    return candles
      .reverse()
      .map((c) => ({
        symbol: c.symbol,
        timestamp: c.timestamp.getTime(),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      }));
  }

  async getRecentCandles(symbol: string, count: number = 20): Promise<CandleDto[]> {
    const candles = await this.candleModel
      .find({ symbol })
      .sort({ timestamp: -1 })
      .limit(count)
      .exec();

    return candles
      .reverse()
      .map((c) => ({
        symbol: c.symbol,
        timestamp: c.timestamp.getTime(),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      }));
  }

  async getCandlesByTimeRange(
    symbol: string,
    startTime: Date,
    endTime: Date,
  ): Promise<CandleDto[]> {
    const candles = await this.candleModel
      .find({
        symbol,
        timestamp: { $gte: startTime, $lte: endTime },
      })
      .sort({ timestamp: 1 })
      .exec();

    return candles.map((c) => ({
      symbol: c.symbol,
      timestamp: c.timestamp.getTime(),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
    }));
  }

  async closeCurrentCandle(symbol: string): Promise<void> {
    await this.saveCandle(symbol);
    this.candleBuffer.delete(symbol);
  }
}

interface CandleData {
  symbol: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
