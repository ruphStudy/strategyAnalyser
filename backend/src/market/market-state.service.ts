import { Injectable, Logger } from '@nestjs/common';
import { CandleDto, MarketTickDto } from '../common/dtos/market.dto';

export interface MarketStateSnapshot {
  symbol: string | null;
  latestTick: MarketTickDto | null;
  currentPrice: number;
  currentCandle: CandleDto | null;
  candles: CandleDto[];
  indicators: any | null;
  latestAnalysis: any | null;
  activeTradePair: any | null;
}

@Injectable()
export class MarketStateService {
  private logger = new Logger('MarketStateService');
  private states = new Map<string, MarketStateSnapshot>();

  processTick(tick: MarketTickDto): void {
    const state = this.getOrCreateState(tick.symbol);
    state.latestTick = tick;
    state.currentPrice = tick.price;
    this.updateCurrentCandle(state, tick);
  }

  initializeHistoricalCandles(symbol: string, historicalCandles: CandleDto[]): void {
    const state = this.getOrCreateState(symbol);
    state.candles = historicalCandles.sort((a, b) => a.timestamp - b.timestamp);
    const latestCandle = state.candles[state.candles.length - 1];
    if (latestCandle && (!state.latestTick || state.currentPrice <= 0)) {
      state.currentPrice = latestCandle.close;
    }
    this.logger.log(
      `Historical candles initialized for ${symbol}: ${state.candles.length} candles loaded`,
    );
  }

  setIndicators(indicators: any | null, symbol?: string): void {
    this.getTargetState(symbol).indicators = indicators;
  }

  setLatestAnalysis(latestAnalysis: any | null, symbol?: string): void {
    this.getTargetState(symbol).latestAnalysis = latestAnalysis;
  }

  setActiveTradePair(activeTradePair: any | null, symbol?: string): void {
    const targetSymbol = symbol || activeTradePair?.symbol;
    if (targetSymbol) {
      this.getOrCreateState(targetSymbol).activeTradePair = activeTradePair;
    }
  }

  getLatestTick(symbol?: string): MarketTickDto | null {
    return this.getTargetState(symbol).latestTick;
  }

  getCurrentPrice(symbol?: string): number {
    return this.getTargetState(symbol).currentPrice;
  }

  getCandles(limit = 100, symbol?: string): CandleDto[] {
    const state = this.getTargetState(symbol);
    const candles = [...state.candles];
    if (state.currentCandle) {
      candles.push(state.currentCandle);
    }

    const result = candles.slice(-limit);
    this.logger.debug(
    `getCandles for ${symbol || 'default'}: returning ${result.length} candles (completed: ${state.candles.length}, current: ${state.currentCandle ? 1 : 0})`,
     
    );
    return result;
  }

  getIndicators(symbol?: string): any | null {
    return this.getTargetState(symbol).indicators;
  }

  getLatestAnalysis(symbol?: string): any | null {
    return this.getTargetState(symbol).latestAnalysis;
  }

  getSnapshot(symbol?: string): MarketStateSnapshot {
    const state = this.getTargetState(symbol);
    return {
      ...state,
      candles: this.getCandles(100, state.symbol || undefined),
    };
  }

  getSnapshots(symbols: string[]): MarketStateSnapshot[] {
    return symbols.map((symbol) => this.getSnapshot(symbol));
  }

  private getTargetState(symbol?: string): MarketStateSnapshot {
    if (symbol) {
      return this.getOrCreateState(symbol);
    }

    const firstState = this.states.values().next().value;
    return firstState || this.getOrCreateState(null);
  }

  private getOrCreateState(symbol: string | null): MarketStateSnapshot {
    const key = symbol || '__default__';
    const existing = this.states.get(key);
    if (existing) {
      return existing;
    }

    const state: MarketStateSnapshot = {
      symbol,
      latestTick: null,
      currentPrice: 0,
      currentCandle: null,
      candles: [],
      indicators: null,
      latestAnalysis: null,
      activeTradePair: null,
    };
    this.states.set(key, state);
    return state;
  }

  private updateCurrentCandle(state: MarketStateSnapshot, tick: MarketTickDto): void {
    const candleTime = Math.floor(tick.timestamp / 60000) * 60000;

    if (!state.currentCandle || state.currentCandle.timestamp !== candleTime) {
      if (state.currentCandle) {
        state.candles.push(state.currentCandle);
        state.candles = state.candles.slice(-100);
        this.logger.debug(
          `New candle completed for ${tick.symbol}: timestamp=${new Date(state.currentCandle.timestamp).toISOString()}, total candles=${state.candles.length}`,
        );
      }

      state.currentCandle = {
        symbol: tick.symbol,
        timestamp: candleTime,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volume: tick.volume,
      };
      return;
    }

    state.currentCandle.high = Math.max(state.currentCandle.high, tick.price);
    state.currentCandle.low = Math.min(state.currentCandle.low, tick.price);
    state.currentCandle.close = tick.price;
    state.currentCandle.volume += tick.volume;
  }
}