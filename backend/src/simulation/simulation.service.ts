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
  private activeTradePair: TradePairData | null = null;

  constructor(
    @InjectModel(TradePair.name)
    private tradePairModel: Model<TradePairDocument>,
  ) {}

  hasActiveTradePair(): boolean {
    return this.activeTradePair !== null && this.activeTradePair.status === 'ACTIVE';
  }

  getActiveTradePair(): TradePairData | null {
    return this.activeTradePair;
  }

  async createTradePair(
    symbol: string,
    entryPrice: number,
    quantity: number,
    buySlPercent: number,
    buyTargetPercent: number,
    sellSlPercent: number,
    sellTargetPercent: number,
    marketSnapshot?: any,
    indicatorSnapshot?: any,
    aiAnalysis?: any,
  ): Promise<TradePairData> {
    if (this.hasActiveTradePair()) {
      throw new Error('A trade pair is already active');
    }

    const entryTime = new Date();
    const buyStopLoss = entryPrice * (1 - buySlPercent / 100);
    const buyTarget = entryPrice * (1 + buyTargetPercent / 100);
    const sellStopLoss = entryPrice * (1 + sellSlPercent / 100);
    const sellTarget = entryPrice * (1 - sellTargetPercent / 100);

    const buyTrade: TradeData = {
      id: `BUY_${Date.now()}`,
      type: 'BUY',
      entryPrice,
      quantity,
      entryTime,
      stopLossPrice: buyStopLoss,
      targetPrice: buyTarget,
      stopLossPercent: buySlPercent,
      targetPercent: buyTargetPercent,
      status: 'ACTIVE',
    };

    const sellTrade: TradeData = {
      id: `SELL_${Date.now()}`,
      type: 'SELL',
      entryPrice,
      quantity,
      entryTime,
      stopLossPrice: sellStopLoss,
      targetPrice: sellTarget,
      stopLossPercent: sellSlPercent,
      targetPercent: sellTargetPercent,
      status: 'ACTIVE',
    };

    const tradePair: TradePairData = {
      id: `PAIR_${Date.now()}`,
      symbol,
      status: 'ACTIVE',
      buyTrade,
      sellTrade,
      pairEntryTime: entryTime,
      marketSnapshot,
      indicatorSnapshot,
      aiAnalysis,
    };

    this.activeTradePair = tradePair;

    // Store in database
    await this.tradePairModel.create({
      pairId: tradePair.id,
      symbol,
      status: 'ACTIVE',
      buyTrade,
      sellTrade,
      pairEntryTime: entryTime,
      marketSnapshot,
      indicatorSnapshot,
      aiAnalysis,
    });

    this.logger.log(
      `Created trade pair ${tradePair.id}: BUY ${quantity}@${entryPrice} (SL: ${buyStopLoss.toFixed(2)}, TP: ${buyTarget.toFixed(2)}) | SELL ${quantity}@${entryPrice} (SL: ${sellStopLoss.toFixed(2)}, TP: ${sellTarget.toFixed(2)})`,
    );

    return tradePair;
  }

  updateTradePrice(tradeId: string, currentPrice: number): 'ACTIVE' | 'SL_HIT' | 'TARGET_HIT' {
    if (!this.activeTradePair) {
      return 'ACTIVE';
    }

    const trade =
      this.activeTradePair.buyTrade.id === tradeId
        ? this.activeTradePair.buyTrade
        : this.activeTradePair.sellTrade.id === tradeId
          ? this.activeTradePair.sellTrade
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
    closeReason: 'SL_HIT' | 'TARGET_HIT',
  ): Promise<void> {
    if (!this.activeTradePair) {
      throw new Error('No active trade pair');
    }

    const trade =
      this.activeTradePair.buyTrade.id === tradeId
        ? this.activeTradePair.buyTrade
        : this.activeTradePair.sellTrade.id === tradeId
          ? this.activeTradePair.sellTrade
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
      `Closed ${trade.type} trade ${trade.id}: P&L ${pnl.toFixed(2)} (${pnlPercent.toFixed(2)}%) - ${closeReason}`,
    );

    // Check if both trades are closed
    if (this.activeTradePair.buyTrade.status === 'CLOSED' && this.activeTradePair.sellTrade.status === 'CLOSED') {
      await this.closeTradePair(exitTime, exitPrice);
    }
  }

  private async closeTradePair(exitTime: Date, lastPrice: number): Promise<void> {
    if (!this.activeTradePair) {
      return;
    }

    const buyPnL = this.activeTradePair.buyTrade.profitLoss || 0;
    const sellPnL = this.activeTradePair.sellTrade.profitLoss || 0;
    const totalPnL = buyPnL + sellPnL;
    const totalPnLPercent = (totalPnL / (this.activeTradePair.buyTrade.entryPrice * this.activeTradePair.buyTrade.quantity + this.activeTradePair.sellTrade.entryPrice * this.activeTradePair.sellTrade.quantity)) * 100;

    const holdingTimeMinutes = Math.round(
      (exitTime.getTime() - this.activeTradePair.pairEntryTime.getTime()) / (1000 * 60),
    );

    this.activeTradePair.status = 'CLOSED';
    this.activeTradePair.pairExitTime = exitTime;
    this.activeTradePair.totalProfitLoss = totalPnL;
    this.activeTradePair.totalProfitLossPercent = totalPnLPercent;
    this.activeTradePair.holdingTimeMinutes = holdingTimeMinutes;

    // Update database
    await this.tradePairModel.findOneAndUpdate(
      { pairId: this.activeTradePair.id },
      {
        status: 'CLOSED',
        buyTrade: this.activeTradePair.buyTrade,
        sellTrade: this.activeTradePair.sellTrade,
        pairExitTime: exitTime,
        totalProfitLoss: totalPnL,
        totalProfitLossPercent: totalPnLPercent,
        holdingTimeMinutes,
      },
    );

    this.logger.log(
      `Closed trade pair ${this.activeTradePair.id}: Total P&L ${totalPnL.toFixed(2)} (${totalPnLPercent.toFixed(2)}%) | Holding Time: ${holdingTimeMinutes}m`,
    );

    this.activeTradePair = null;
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
}
