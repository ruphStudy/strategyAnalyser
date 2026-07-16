import { Injectable, Logger } from '@nestjs/common';
import { CandleDto } from '../common/dtos/market.dto';

@Injectable()
export class IndicatorService {
  private logger = new Logger('IndicatorService');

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

  private calculateEMAValues(values: number[], period: number): number[] {
    if (values.length === 0) return [];

    const emaValues: number[] = [];
    const multiplier = 2 / (period + 1);
    let ema = values[0];

    for (let index = 0; index < values.length; index++) {
      if (index < period - 1) {
        ema = this.calculateSMA(values.slice(0, index + 1));
      } else if (index === period - 1) {
        ema = this.calculateSMA(values.slice(0, period));
      } else {
        ema = values[index] * multiplier + ema * (1 - multiplier);
      }

      emaValues.push(ema);
    }

    return emaValues;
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
    if (prices.length === 0) {
      return { macd: 0, signal: 0, histogram: 0 };
    }

    const ema12Values = this.calculateEMAValues(prices, 12);
    const ema26Values = this.calculateEMAValues(prices, 26);
    const macdValues = prices.map((_, index) => ema12Values[index] - ema26Values[index]);
    const signalValues = this.calculateEMAValues(macdValues, 9);
    const macd = macdValues[macdValues.length - 1];
    const signal = signalValues[signalValues.length - 1];
    const histogram = macd - signal;

    return { macd, signal, histogram };
  }

  /**
   * Calculate ADX (Average Directional Index)
   */
  calculateADX(candles: CandleDto[], period: number = 14): number {
    if (candles.length < period * 2) return 0;

    const trueRanges: number[] = [];
    const plusDirectionalMoves: number[] = [];
    const minusDirectionalMoves: number[] = [];

    for (let i = 1; i < candles.length; i++) {
      const curr = candles[i];
      const prev = candles[i - 1];

      const upMove = curr.high - prev.high;
      const downMove = prev.low - curr.low;
      const trueRange = Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close),
      );

      trueRanges.push(trueRange);
      plusDirectionalMoves.push(upMove > downMove && upMove > 0 ? upMove : 0);
      minusDirectionalMoves.push(downMove > upMove && downMove > 0 ? downMove : 0);
    }

    let smoothedTrueRange = trueRanges.slice(0, period).reduce((sum, value) => sum + value, 0);
    let smoothedPlusDM = plusDirectionalMoves.slice(0, period).reduce((sum, value) => sum + value, 0);
    let smoothedMinusDM = minusDirectionalMoves.slice(0, period).reduce((sum, value) => sum + value, 0);
    const directionalIndexes: number[] = [];

    for (let index = period; index < trueRanges.length; index++) {
      smoothedTrueRange = smoothedTrueRange - smoothedTrueRange / period + trueRanges[index];
      smoothedPlusDM = smoothedPlusDM - smoothedPlusDM / period + plusDirectionalMoves[index];
      smoothedMinusDM = smoothedMinusDM - smoothedMinusDM / period + minusDirectionalMoves[index];

      if (smoothedTrueRange === 0) {
        directionalIndexes.push(0);
        continue;
      }

      const plusDI = (smoothedPlusDM / smoothedTrueRange) * 100;
      const minusDI = (smoothedMinusDM / smoothedTrueRange) * 100;
      const directionalSum = plusDI + minusDI;
      const directionalIndex = directionalSum === 0 ? 0 : (Math.abs(plusDI - minusDI) / directionalSum) * 100;
      directionalIndexes.push(directionalIndex);
    }

    if (directionalIndexes.length === 0) {
      return 0;
    }

    const recentDirectionalIndexes = directionalIndexes.slice(-period);
    const adx = this.calculateSMA(recentDirectionalIndexes);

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
    return this.calculateIndicatorSnapshot(symbol, candles);
  }

  calculateIndicatorSnapshot(
    symbol: string,
    candles: CandleDto[],
  ): any | null {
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

    return snapshot;
  }

  /**
   * Get latest indicator snapshot
   */
  async getLatestSnapshot(symbol: string): Promise<any> {
    return null;
  }

  /**
   * Get historical snapshots
   */
  async getHistoricalSnapshots(symbol: string, limit: number = 100): Promise<any[]> {
    return [];
  }
}
