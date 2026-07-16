import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TradePair, TradePairDocument } from './schemas/trade-pair.schema';

export interface TradeData {
  id: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  quantity: number;
  entryTime: Date;
  stopLossPrice: number;
  targetPrice: number;
  stopLossPercent: number;
  targetPercent: number;
  atr?: number;
  stopLossMultiplier?: number;
  targetMultiplier?: number;
  stopLossPoints?: number;
  targetPoints?: number;
  inputQuantity?: number;
  lots?: number;
  lotSize?: number;
  isDerivative?: boolean;
  status: 'ACTIVE' | 'CLOSED';
  exitPrice?: number;
  exitTime?: Date;
  profitLoss?: number;
  profitLossPercent?: number;
  closeReason?: string;
}

export interface TradePairData {
  id: string;
  symbol: string;
  symbolName?: string;
  status: 'ACTIVE' | 'CLOSED';
  buyTrade: TradeData;
  sellTrade: TradeData;
  pairEntryTime: Date;
  pairExitTime?: Date;
  totalProfitLoss?: number;
  totalProfitLossPercent?: number;
  holdingTimeMinutes?: number;
  marketSnapshot?: any;
  indicatorSnapshot?: any;
  aiAnalysis?: any;
}

@Injectable()
export class SimulationService {
  private logger = new Logger('SimulationService');
  private activeTradePairs = new Map<string, TradePairData>();

  constructor(
    @InjectModel(TradePair.name)
    private tradePairModel: Model<TradePairDocument>,
  ) {}

  async restoreActiveTradePairsFromDatabase(): Promise<TradePairData[]> {
    const activePairs = await this.tradePairModel.find({ status: 'ACTIVE' }).exec();
    this.activeTradePairs.clear();

    for (const pair of activePairs) {
      const restoredPair = this.mapTradePairDocument(pair);
      this.activeTradePairs.set(restoredPair.symbol, restoredPair);
    }

    this.logger.log(`Restored active TradePairs from MongoDB: ${activePairs.length}`);
    return this.getActiveTradePairs();
  }

  async getActiveTradePairFromDatabase(symbol?: string): Promise<TradePairData | null> {
    const query = symbol ? { symbol, status: 'ACTIVE' } : { status: 'ACTIVE' };
    const activePair = await this.tradePairModel.findOne(query).sort({ pairEntryTime: -1 }).exec();
    return activePair ? this.mapTradePairDocument(activePair) : null;
  }

  async getActiveTradePairsFromDatabase(): Promise<TradePairData[]> {
    const activePairs = await this.tradePairModel.find({ status: 'ACTIVE' }).sort({ pairEntryTime: -1 }).exec();
    return activePairs.map((pair) => this.mapTradePairDocument(pair));
  }

  hasActiveTradePair(symbol?: string): boolean {
    if (symbol) {
      return this.activeTradePairs.get(symbol)?.status === 'ACTIVE';
    }

    return Array.from(this.activeTradePairs.values()).some((pair) => pair.status === 'ACTIVE');
  }

  getActiveTradePair(symbol?: string): TradePairData | null {
    if (symbol) {
      return this.activeTradePairs.get(symbol) || null;
    }

    return Array.from(this.activeTradePairs.values()).find((pair) => pair.status === 'ACTIVE') || null;
  }

  getActiveTradePairs(): TradePairData[] {
    return Array.from(this.activeTradePairs.values()).filter((pair) => pair.status === 'ACTIVE');
  }

  async createTradePair(
    symbol: string,
    entryPrice: number,
    quantity: number,
    marketSnapshot?: any,
    indicatorSnapshot?: any,
    aiAnalysis?: any,
    symbolName?: string,
    quantityMeta?: any,
  ): Promise<TradePairData> {
    if (this.hasActiveTradePair(symbol)) {
      this.logger.warn(`Active Trade Check for ${symbol}: BLOCKED - active trade pair already exists`);
      throw new Error(`A trade pair is already active for ${symbol}`);
    }
    this.logger.log(`Active Trade Check for ${symbol}: CLEAR - no active trade pair exists`);
    this.logger.log(`TradePair Creation for ${symbol}: starting at entry ${entryPrice} quantity ${quantity}`);

    const entryTime = new Date();
    const atr = this.parsePositiveNumber(indicatorSnapshot?.atr14, 'ATR');
    const stopLossMultiplier = this.parsePositiveNumber(aiAnalysis?.stopLossMultiplier, 'stopLossMultiplier');
    const targetMultiplier = this.parsePositiveNumber(aiAnalysis?.targetMultiplier, 'targetMultiplier');
    const stopLossPoints = this.roundPrice(atr * stopLossMultiplier);
    const targetPoints = this.roundPrice(atr * targetMultiplier);
    const buyStopLoss = this.roundPrice(entryPrice - stopLossPoints);
    const buyTarget = this.roundPrice(entryPrice + targetPoints);
    const sellStopLoss = this.roundPrice(entryPrice + stopLossPoints);
    const sellTarget = this.roundPrice(entryPrice - targetPoints);
    const stopLossPercent = Number(((stopLossPoints / entryPrice) * 100).toFixed(4));
    const targetPercent = Number(((targetPoints / entryPrice) * 100).toFixed(4));

    if (buyStopLoss <= 0 || sellTarget <= 0) {
      throw new Error(`ATR Trade Calculation failed for ${symbol}: calculated stop/target is not valid for entry ${entryPrice}`);
    }

    const buyTrade: TradeData = {
      id: `BUY_${Date.now()}`,
      type: 'BUY',
      entryPrice,
      quantity,
      entryTime,
      stopLossPrice: buyStopLoss,
      targetPrice: buyTarget,
      stopLossPercent,
      targetPercent,
      atr,
      stopLossMultiplier,
      targetMultiplier,
      stopLossPoints,
      targetPoints,
      inputQuantity: quantityMeta?.inputQuantity,
      lots: quantityMeta?.lots,
      lotSize: quantityMeta?.lotSize,
      isDerivative: quantityMeta?.isDerivative,
      status: 'ACTIVE',
    };
    this.logger.log(
      `BUY Creation for ${symbol}: ${buyTrade.id} entry=${entryPrice} quantity=${quantity} ATR=${atr} stopLossMultiplier=${stopLossMultiplier} targetMultiplier=${targetMultiplier} stopLoss=${buyStopLoss.toFixed(2)} target=${buyTarget.toFixed(2)}`,
    );

    const sellTrade: TradeData = {
      id: `SELL_${Date.now()}`,
      type: 'SELL',
      entryPrice,
      quantity,
      entryTime,
      stopLossPrice: sellStopLoss,
      targetPrice: sellTarget,
      stopLossPercent,
      targetPercent,
      atr,
      stopLossMultiplier,
      targetMultiplier,
      stopLossPoints,
      targetPoints,
      inputQuantity: quantityMeta?.inputQuantity,
      lots: quantityMeta?.lots,
      lotSize: quantityMeta?.lotSize,
      isDerivative: quantityMeta?.isDerivative,
      status: 'ACTIVE',
    };
    this.logger.log(
      `SELL Creation for ${symbol}: ${sellTrade.id} entry=${entryPrice} quantity=${quantity} ATR=${atr} stopLossMultiplier=${stopLossMultiplier} targetMultiplier=${targetMultiplier} stopLoss=${sellStopLoss.toFixed(2)} target=${sellTarget.toFixed(2)}`,
    );

    const tradePair: TradePairData = {
      id: `PAIR_${Date.now()}`,
      symbol,
      symbolName,
      status: 'ACTIVE',
      buyTrade,
      sellTrade,
      pairEntryTime: entryTime,
      marketSnapshot,
      indicatorSnapshot,
      aiAnalysis,
    };

    await this.tradePairModel.create({
      pairId: tradePair.id,
      symbol: tradePair.symbol,
      symbolName: tradePair.symbolName,
      status: tradePair.status,
      buyTrade: tradePair.buyTrade,
      sellTrade: tradePair.sellTrade,
      pairEntryTime: tradePair.pairEntryTime,
      marketSnapshot: tradePair.marketSnapshot,
      indicatorSnapshot: tradePair.indicatorSnapshot,
      aiAnalysis: tradePair.aiAnalysis,
    });
    this.logger.log(`TradePair Created for ${symbol}: saved ${tradePair.id} with status ${tradePair.status}`);

    this.activeTradePairs.set(symbol, tradePair);

    this.logger.log(
      `Created trade pair ${tradePair.id}: BUY ${quantity}@${entryPrice} (SL: ${buyStopLoss.toFixed(2)}, TP: ${buyTarget.toFixed(2)}) | SELL ${quantity}@${entryPrice} (SL: ${sellStopLoss.toFixed(2)}, TP: ${sellTarget.toFixed(2)})`,
    );

    return tradePair;
  }

  updateTradePrice(tradeId: string, currentPrice: number): 'ACTIVE' | 'SL_HIT' | 'TARGET_HIT' {
    const activeTradePair = this.findActiveTradePairByTradeId(tradeId);
    if (!activeTradePair) {
      return 'ACTIVE';
    }

    const trade =
      activeTradePair.buyTrade.id === tradeId
        ? activeTradePair.buyTrade
        : activeTradePair.sellTrade.id === tradeId
          ? activeTradePair.sellTrade
          : null;

    if (!trade) {
      return 'ACTIVE';
    }

    // BUY trade checks
    if (trade.type === 'BUY') {
      if (currentPrice <= trade.stopLossPrice) {
        return 'SL_HIT';
      }
      if (currentPrice >= trade.targetPrice) {
        return 'TARGET_HIT';
      }
    }

    // SELL trade checks
    if (trade.type === 'SELL') {
      if (currentPrice >= trade.stopLossPrice) {
        return 'SL_HIT';
      }
      if (currentPrice <= trade.targetPrice) {
        return 'TARGET_HIT';
      }
    }

    return 'ACTIVE';
  }

  async closeTrade(
    tradeId: string,
    exitPrice: number,
    closeReason: 'SL_HIT' | 'TARGET_HIT' | 'MARKET_CLOSE',
  ): Promise<void> {
    const activeTradePair = this.findActiveTradePairByTradeId(tradeId);
    if (!activeTradePair) {
      throw new Error('No active trade pair');
    }

    const trade =
      activeTradePair.buyTrade.id === tradeId
        ? activeTradePair.buyTrade
        : activeTradePair.sellTrade.id === tradeId
          ? activeTradePair.sellTrade
          : null;

    if (!trade) {
      throw new Error('Trade not found');
    }

    const exitTime = new Date();
    const pnl = trade.type === 'BUY'
      ? (exitPrice - trade.entryPrice) * trade.quantity
      : (trade.entryPrice - exitPrice) * trade.quantity;
    const pnlPercent = (pnl / (trade.entryPrice * trade.quantity)) * 100;

    trade.status = 'CLOSED';
    trade.exitPrice = exitPrice;
    trade.exitTime = exitTime;
    trade.profitLoss = pnl;
    trade.profitLossPercent = pnlPercent;
    trade.closeReason = closeReason;

    this.logger.log(
      `${trade.type} Completed for ${activeTradePair.symbol}: ${trade.id} P&L ${pnl.toFixed(2)} (${pnlPercent.toFixed(2)}%) - ${closeReason}`,
    );

    // Check if both trades are closed
    if (activeTradePair.buyTrade.status === 'CLOSED' && activeTradePair.sellTrade.status === 'CLOSED') {
      await this.closeTradePair(activeTradePair, exitTime, exitPrice);
    }
  }

  private async closeTradePair(activeTradePair: TradePairData, exitTime: Date, lastPrice: number): Promise<void> {
    const buyPnL = activeTradePair.buyTrade.profitLoss || 0;
    const sellPnL = activeTradePair.sellTrade.profitLoss || 0;
    const totalPnL = buyPnL + sellPnL;
    const totalPnLPercent = (totalPnL / (activeTradePair.buyTrade.entryPrice * activeTradePair.buyTrade.quantity + activeTradePair.sellTrade.entryPrice * activeTradePair.sellTrade.quantity)) * 100;

    const holdingTimeMinutes = Math.round(
      (exitTime.getTime() - activeTradePair.pairEntryTime.getTime()) / (1000 * 60),
    );

    activeTradePair.status = 'CLOSED';
    activeTradePair.pairExitTime = exitTime;
    activeTradePair.totalProfitLoss = totalPnL;
    activeTradePair.totalProfitLossPercent = totalPnLPercent;
    activeTradePair.holdingTimeMinutes = holdingTimeMinutes;

    const updateResult = await this.tradePairModel.updateOne(
      { pairId: activeTradePair.id },
      {
        $set: {
          status: 'CLOSED',
          buyTrade: activeTradePair.buyTrade,
          sellTrade: activeTradePair.sellTrade,
          pairExitTime: exitTime,
          totalProfitLoss: totalPnL,
          totalProfitLossPercent: totalPnLPercent,
          holdingTimeMinutes,
        },
      },
    );

    if (updateResult.matchedCount === 0) {
      throw new Error(`TradePair Save failed for ${activeTradePair.symbol}: saved pair ${activeTradePair.id} was not found for close update`);
    }

    this.logger.log(
      `TradePair Completed for ${activeTradePair.symbol}: ${activeTradePair.id} Total P&L ${totalPnL.toFixed(2)} (${totalPnLPercent.toFixed(2)}%) | Holding Time: ${holdingTimeMinutes}m`,
    );

    this.activeTradePairs.delete(activeTradePair.symbol);
  }

  private findActiveTradePairByTradeId(tradeId: string): TradePairData | null {
    return Array.from(this.activeTradePairs.values()).find(
      (pair) => pair.buyTrade.id === tradeId || pair.sellTrade.id === tradeId,
    ) || null;
  }

  private parsePositiveNumber(value: any, fieldName: string): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`ATR Trade Calculation failed: ${fieldName} must be a positive number`);
    }

    return Number(parsed.toFixed(4));
  }

  private roundPrice(value: number): number {
    return Number(value.toFixed(4));
  }

  private mapTradePairDocument(pair: any): TradePairData {
    return {
      id: pair.pairId,
      symbol: pair.symbol,
      symbolName: pair.symbolName,
      status: pair.status,
      buyTrade: pair.buyTrade,
      sellTrade: pair.sellTrade,
      pairEntryTime: pair.pairEntryTime,
      pairExitTime: pair.pairExitTime,
      totalProfitLoss: pair.totalProfitLoss,
      totalProfitLossPercent: pair.totalProfitLossPercent,
      holdingTimeMinutes: pair.holdingTimeMinutes,
      marketSnapshot: pair.marketSnapshot,
      indicatorSnapshot: pair.indicatorSnapshot,
      aiAnalysis: pair.aiAnalysis,
    };
  }

  async getCompletedTradePairs(symbol: string, limit: number = 50): Promise<any[]> {
    return this.tradePairModel
      .find({ symbol, status: 'CLOSED' })
      .sort({ pairEntryTime: -1 })
      .limit(limit)
      .exec();
  }

  async getTradePairStats(symbol: string): Promise<any> {
    const pairs = await this.tradePairModel.find({ symbol, status: 'CLOSED' }).exec();

    if (pairs.length === 0) {
      return {
        totalPairs: 0,
        winningPairs: 0,
        losingPairs: 0,
        winRate: 0,
        totalProfitLoss: 0,
        averageHoldingTime: 0,
      };
    }

    const winningPairs = pairs.filter((p) => (p.totalProfitLoss || 0) > 0).length;
    const losingPairs = pairs.filter((p) => (p.totalProfitLoss || 0) <= 0).length;
    const totalPnL = pairs.reduce((sum, p) => sum + (p.totalProfitLoss || 0), 0);
    const avgHoldingTime = pairs.reduce((sum, p) => sum + (p.holdingTimeMinutes || 0), 0) / pairs.length;

    return {
      totalPairs: pairs.length,
      winningPairs,
      losingPairs,
      winRate: ((winningPairs / pairs.length) * 100).toFixed(2),
      totalProfitLoss: totalPnL.toFixed(2),
      averageHoldingTime: Math.round(avgHoldingTime),
    };
  }

  /**
   * Close an entire trade pair at market close
   * Closes both BUY and SELL trades using the last known price
   */
  async closeTradePairAtMarketClose(tradePair: TradePairData, lastPrice: number): Promise<void> {
    this.logger.log(`Market Close Auto-Close for ${tradePair.symbol}: closing trade pair ${tradePair.id} at price ${lastPrice}`);

    // Close BUY trade if still active
    if (tradePair.buyTrade.status === 'ACTIVE') {
      await this.closeTrade(tradePair.buyTrade.id, lastPrice, 'MARKET_CLOSE');
      this.logger.log(`BUY Trade Closed at Market Close for ${tradePair.symbol}: ${tradePair.buyTrade.id} at ${lastPrice}`);
    }

    // Close SELL trade if still active
    if (tradePair.sellTrade.status === 'ACTIVE') {
      await this.closeTrade(tradePair.sellTrade.id, lastPrice, 'MARKET_CLOSE');
      this.logger.log(`SELL Trade Closed at Market Close for ${tradePair.symbol}: ${tradePair.sellTrade.id} at ${lastPrice}`);
    }

    this.logger.log(`Market Close Auto-Close Complete for ${tradePair.symbol}: ${tradePair.id} - both trades closed`);
  }

  /**
   * Close all ACTIVE trade pairs from previous trading days
   * Called on application startup to clean up stale trades
   */
  async closeStaleActiveTrades(): Promise<number> {
    const activePairs = await this.getActiveTradePairsFromDatabase();
    let closedCount = 0;

    for (const tradePair of activePairs) {
      const { MarketHoursUtil } = await import('../common/utils/market-hours.util');
      
      if (MarketHoursUtil.isTradeFromPreviousDay(tradePair.pairEntryTime)) {
        this.logger.log(`Stale Trade Detected for ${tradePair.symbol}: ${tradePair.id} from ${tradePair.pairEntryTime.toISOString()}`);
        
        // Use last known price from indicator snapshot or market snapshot
        const lastPrice = tradePair.indicatorSnapshot?.price 
          || tradePair.marketSnapshot?.price 
          || tradePair.buyTrade.entryPrice;

        await this.closeTradePairAtMarketClose(tradePair, lastPrice);
        closedCount++;
      }
    }

    if (closedCount > 0) {
      this.logger.log(`Stale Trade Cleanup Complete: closed ${closedCount} trade pairs from previous days`);
    } else {
      this.logger.log('Stale Trade Cleanup: no stale trades found');
    }

    return closedCount;
  }
}
