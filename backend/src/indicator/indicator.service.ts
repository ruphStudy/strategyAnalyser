import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { IndicatorSnapshot, IndicatorSnapshotDocument } from './schemas/indicator-snapshot.schema';
import { CandleDto } from '../common/dtos/market.dto';

@Injectable()
export class IndicatorService {
  private logger = new Logger('IndicatorService');

  constructor(
    @InjectModel(IndicatorSnapshot.name)
    private indicatorSnapshotModel: Model<IndicatorSnapshotDocument>,
  ) {}

  /**
   * Calculate EMA (Exponential Moving Average)
   */
  calculateEMA(prices: number[], period: number): number {
    if (prices.length === 0) return 0;
    if (prices.length < period) {
      return this.calculateSMA(prices);
    }

    const multiplier = 2 / (period + 1);
    let ema = this.calculateSMA(prices.slice(0, period));

    for (let i = period; i < prices.length; i++) {
      ema = prices[i] * multiplier + ema * (1 - multiplier);
    }

    return ema;
  }

  /**
   * Calculate SMA (Simple Moving Average)
   */
  calculateSMA(prices: number[]): number {
    if (prices.length === 0) return 0;
    return prices.reduce((a, b) => a + b, 0) / prices.length;
  }

  /**
   * Calculate RSI (Relative Strength Index)
   */
  calculateRSI(prices: number[], period: number = 14): number {
    if (prices.length < period + 1) return 50; // Neutral if insufficient data

    const changes = [];
    for (let i = 1; i < prices.length; i++) {
      changes.push(prices[i] - prices[i - 1]);
    }

    const gains = changes.filter((c) => c > 0);
    const losses = changes.filter((c) => c < 0).map((c) => Math.abs(c));

    const avgGain =
      gains.length > 0 ? gains.slice(-period).reduce((a, b) => a + b, 0) / period : 0;
    const avgLoss =
      losses.length > 0 ? losses.slice(-period).reduce((a, b) => a + b, 0) / period : 0;

    if (avgLoss === 0) {
      return avgGain > 0 ? 100 : 50;
    }

    const rs = avgGain / avgLoss;
    const rsi = 100 - 100 / (1 + rs);

    return rsi;
  }

  /**
   * Calculate ATR (Average True Range)
   */
  calculateATR(candles: CandleDto[], period: number = 14): number {
    if (candles.length < period) return 0;

    const trueRanges = [];
    for (let i = 1; i < candles.length; i++) {
      const curr = candles[i];
      const prev = candles[i - 1];

      const tr = Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close),
      );
      trueRanges.push(tr);
    }

    const atr = trueRanges.slice(-period).reduce((a, b) => a + b, 0) / period;
    return atr;
  }

  /**
   * Calculate MACD (Moving Average Convergence Divergence)
   */
  calculateMACD(prices: number[]): { macd: number; signal: number; histogram: number } {
    const ema12 = this.calculateEMA(prices, 12);
    const ema26 = this.calculateEMA(prices, 26);
    const macd = ema12 - ema26;

    // Calculate signal line (9-period EMA of MACD)
    const recentPrices = prices.slice(-26);
    const ema12Recent = this.calculateEMA(recentPrices, 12);
    const ema26Recent = this.calculateEMA(recentPrices, 26);
    const macdRecent = ema12Recent - ema26Recent;

    const signal = (macd + macdRecent) / 2; // Simplified signal calculation
    const histogram = macd - signal;

    return { macd, signal, histogram };
  }

  /**
   * Calculate ADX (Average Directional Index)
   */
  calculateADX(candles: CandleDto[], period: number = 14): number {
    if (candles.length < period * 2) return 0;

    let plusDM = 0;
    let minusDM = 0;
    let tr = 0;

    for (let i = 1; i < candles.length; i++) {
      const curr = candles[i];
      const prev = candles[i - 1];

      const upMove = curr.high - prev.high;
      const downMove = prev.low - curr.low;

      if (upMove > downMove && upMove > 0) {
        plusDM += upMove;
      } else {
        plusDM = 0;
      }

      if (downMove > upMove && downMove > 0) {
        minusDM += downMove;
      } else {
        minusDM = 0;
      }

      tr += Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close),
      );
    }

    const di = Math.abs(plusDM - minusDM) / tr;
    const adx = (di / (plusDM + minusDM)) * 100;

    return Math.min(100, Math.max(0, adx));
  }

  /**
   * Calculate VWAP (Volume Weighted Average Price)
   */
  calculateVWAP(candles: CandleDto[]): number {
    if (candles.length === 0) return 0;

    let cumulativeTP = 0;
    let cumulativeVolume = 0;

    for (const candle of candles) {
      const tp = (candle.high + candle.low + candle.close) / 3;
      cumulativeTP += tp * candle.volume;
      cumulativeVolume += candle.volume;
    }

    return cumulativeVolume > 0 ? cumulativeTP / cumulativeVolume : 0;
  }

  /**
   * Calculate Average Volume
   */
  calculateAverageVolume(candles: CandleDto[], period: number = 20): number {
    if (candles.length === 0) return 0;
    const recentCandles = candles.slice(-period);
    const sum = recentCandles.reduce((a, b) => a + b.volume, 0);
    return sum / recentCandles.length;
  }

  /**
   * Calculate Average Candle Size
   */
  calculateAverageCandleSize(candles: CandleDto[], period: number = 20): number {
    if (candles.length === 0) return 0;
    const recentCandles = candles.slice(-period);
    const sizes = recentCandles.map((c) => Math.abs(c.close - c.open));
    const sum = sizes.reduce((a, b) => a + b, 0);
    return sum / sizes.length;
  }

  /**
   * Calculate Upper Wick Percentage
   */
  calculateUpperWickPercent(candles: CandleDto[], period: number = 20): number {
    if (candles.length === 0) return 0;
    const recentCandles = candles.slice(-period);
    let totalWickPercent = 0;

    for (const candle of recentCandles) {
      const range = candle.high - candle.low;
      if (range > 0) {
        const open = candle.open;
        const close = candle.close;
        const closePrice = Math.max(open, close);
        const wickSize = candle.high - closePrice;
        totalWickPercent += (wickSize / range) * 100;
      }
    }

    return totalWickPercent / recentCandles.length;
  }

  /**
   * Calculate Lower Wick Percentage
   */
  calculateLowerWickPercent(candles: CandleDto[], period: number = 20): number {
    if (candles.length === 0) return 0;
    const recentCandles = candles.slice(-period);
    let totalWickPercent = 0;

    for (const candle of recentCandles) {
      const range = candle.high - candle.low;
      if (range > 0) {
        const open = candle.open;
        const close = candle.close;
        const closePrice = Math.min(open, close);
        const wickSize = closePrice - candle.low;
        totalWickPercent += (wickSize / range) * 100;
      }
    }

    return totalWickPercent / recentCandles.length;
  }

  /**
   * Create a complete indicator snapshot
   */
  async createIndicatorSnapshot(
    symbol: string,
    candles: CandleDto[],
  ): Promise<any> {
    if (candles.length < 26) {
      this.logger.warn(`Insufficient candles for ${symbol}: ${candles.length}`);
      return null;
    }

    const closePrices = candles.map((c) => c.close);
    const ema20 = this.calculateEMA(closePrices, 20);
    const ema50 = this.calculateEMA(closePrices, 50);
    const rsi14 = this.calculateRSI(closePrices, 14);
    const atr14 = this.calculateATR(candles, 14);
    const { macd, signal, histogram } = this.calculateMACD(closePrices);
    const adx14 = this.calculateADX(candles, 14);
    const vwap = this.calculateVWAP(candles);
    const avgVolume = this.calculateAverageVolume(candles, 20);
    const avgCandleSize = this.calculateAverageCandleSize(candles, 20);
    const upperWickPercent = this.calculateUpperWickPercent(candles, 20);
    const lowerWickPercent = this.calculateLowerWickPercent(candles, 20);

    const snapshot = {
      symbol,
      timestamp: new Date(),
      price: candles[candles.length - 1].close,
      ema20,
      ema50,
      rsi14,
      atr14,
      macd,
      macdSignal: signal,
      macdHistogram: histogram,
      adx14,
      vwap,
      averageVolume: avgVolume,
      averageCandleSize: avgCandleSize,
      upperWickPercent,
      lowerWickPercent,
    };

    // Store snapshot
    await this.indicatorSnapshotModel.create(snapshot);

    return snapshot;
  }

  /**
   * Get latest indicator snapshot
   */
  async getLatestSnapshot(symbol: string): Promise<any> {
    return this.indicatorSnapshotModel
      .findOne({ symbol })
      .sort({ timestamp: -1 })
      .exec();
  }

  /**
   * Get historical snapshots
   */
  async getHistoricalSnapshots(symbol: string, limit: number = 100): Promise<any[]> {
    return this.indicatorSnapshotModel
      .find({ symbol })
      .sort({ timestamp: -1 })
      .limit(limit)
      .exec();
  }
}
