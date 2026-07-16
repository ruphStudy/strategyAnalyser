import { Injectable } from '@nestjs/common';
import { SimulationService } from '../simulation/simulation.service';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';
import { BrokerageCalculatorService } from '../common/services/brokerage-calculator.service';

@Injectable()
export class ReportService {
  constructor(
    private simulationService: SimulationService,
    private aiAnalysisService: AIAnalysisService,
    private brokerageCalculator: BrokerageCalculatorService,
  ) {}

  private derivePairCloseReason(buyReason?: string, sellReason?: string): string {
    if (buyReason === 'TARGET_HIT' && sellReason === 'SL_HIT') return 'BUY_TARGET_SELL_SL';
    if (sellReason === 'TARGET_HIT' && buyReason === 'SL_HIT') return 'SELL_TARGET_BUY_SL';
    if (buyReason === 'TARGET_HIT' && sellReason === 'TARGET_HIT') return 'BOTH_TARGET_HIT';
    if (buyReason === 'SL_HIT' && sellReason === 'SL_HIT') return 'BOTH_SL_HIT';
    if (buyReason === 'MARKET_CLOSE' || sellReason === 'MARKET_CLOSE') return 'MARKET_CLOSE';
    if (buyReason === 'MANUAL_CLOSE' || sellReason === 'MANUAL_CLOSE') return 'MANUAL_CLOSE';
    return 'UNKNOWN';
  }

  async getTradeHistoryReport(symbol: string, limit: number = 1000, dateFrom?: string, dateTo?: string): Promise<any> {
    const allTrades = await this.simulationService.getCompletedTradePairs(symbol, limit);
    let trades = allTrades;
    if (dateFrom) {
      const fromDate = new Date(dateFrom);
      fromDate.setHours(0, 0, 0, 0);
      trades = trades.filter((t) => new Date(t.pairEntryTime) >= fromDate);
    }
    if (dateTo) {
      const toDate = new Date(dateTo);
      toDate.setHours(23, 59, 59, 999);
      trades = trades.filter((t) => new Date(t.pairEntryTime) <= toDate);
    }
    const profits = trades.map((t) => Number(t.totalProfitLoss || 0));
    const wins = profits.filter((p) => p > 0);
    const losses = profits.filter((p) => p < 0);
    const grossProfit = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const netProfit = profits.reduce((a, b) => a + b, 0);
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
    const holdingTimes = trades.filter((t) => t.holdingTimeMinutes).map((t) => t.holdingTimeMinutes);
    const avgHoldingTime = holdingTimes.length ? holdingTimes.reduce((a, b) => a + b, 0) / holdingTimes.length : 0;
    const totalCharges = trades.reduce((sum, t) => {
      const bc = this.brokerageCalculator.calculateForLeg(t.buyTrade.entryPrice, t.buyTrade.exitPrice, t.buyTrade.quantity, t.buyTrade.isDerivative);
      const sc = this.brokerageCalculator.calculateForLeg(t.sellTrade.entryPrice, t.sellTrade.exitPrice, t.sellTrade.quantity, t.sellTrade.isDerivative);
      return sum + bc + sc;
    }, 0);
    const netProfitAfterCharges = netProfit - totalCharges;
    
    return {
      summary: {
        totalTrades: trades.length,
        winningTrades: wins.length,
        losingTrades: losses.length,
        buyTrades: trades.length,
        sellTrades: trades.length,
        winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit,
        averageProfit: wins.length ? grossProfit / wins.length : 0,
        averageLoss: losses.length ? grossLoss / losses.length : 0,
        profitFactor,
        averageHoldingTime: avgHoldingTime,
        longestWinningStreak: 0,
        longestLosingStreak: 0,
        marketCloseExits: trades.filter((t) => t.buyTrade?.closeReason === 'MARKET_CLOSE' || t.sellTrade?.closeReason === 'MARKET_CLOSE').length,
        targetExits: trades.filter((t) => t.buyTrade?.closeReason === 'TARGET_HIT' || t.sellTrade?.closeReason === 'TARGET_HIT').length,
        stopLossExits: trades.filter((t) => t.buyTrade?.closeReason === 'SL_HIT' || t.sellTrade?.closeReason === 'SL_HIT').length,
        totalCharges,
        netProfitAfterCharges,
        chargesAsPercentOfGrossProfit: Math.abs(netProfit) > 0 ? (totalCharges / Math.abs(netProfit)) * 100 : 0,
      },
      trades: trades.map((t) => {
        const buyCharges = this.brokerageCalculator.calculateForLeg(t.buyTrade.entryPrice, t.buyTrade.exitPrice, t.buyTrade.quantity, t.buyTrade.isDerivative);
        const sellCharges = this.brokerageCalculator.calculateForLeg(t.sellTrade.entryPrice, t.sellTrade.exitPrice, t.sellTrade.quantity, t.sellTrade.isDerivative);
        const pairTotalCharges = buyCharges + sellCharges;
        return {
        tradeId: t.pairId,
        entryTime: t.pairEntryTime,
        exitTime: t.pairExitTime,
        symbol: t.symbol,
        symbolName: t.symbolName,
        instrumentType: t.buyTrade?.isDerivative ? 'DERIVATIVE' : 'EQUITY',
        inputQuantity: t.buyTrade?.inputQuantity ?? t.buyTrade?.quantity,
        lots: t.buyTrade?.lots ?? null,
        lotSize: t.buyTrade?.lotSize ?? null,
        actualQuantity: t.buyTrade?.quantity,
        buyTrade: {
          direction: 'BUY',
          entryPrice: t.buyTrade.entryPrice,
          quantity: t.buyTrade.quantity,
          exitPrice: t.buyTrade.exitPrice,
          profitLoss: t.buyTrade.profitLoss,
          profitLossPercent: t.buyTrade.profitLossPercent,
          closeReason: t.buyTrade.closeReason,
        },
        sellTrade: {
          direction: 'SELL',
          entryPrice: t.sellTrade.entryPrice,
          quantity: t.sellTrade.quantity,
          exitPrice: t.sellTrade.exitPrice,
          profitLoss: t.sellTrade.profitLoss,
          profitLossPercent: t.sellTrade.profitLossPercent,
          closeReason: t.sellTrade.closeReason,
        },
        pairCloseReason: this.derivePairCloseReason(t.buyTrade?.closeReason, t.sellTrade?.closeReason),
        holdingTime: t.holdingTimeMinutes,
        entryValue: t.buyTrade.entryPrice * t.buyTrade.quantity + t.sellTrade.entryPrice * t.sellTrade.quantity,
        exitValue: (t.buyTrade.exitPrice || 0) * t.buyTrade.quantity + (t.sellTrade.exitPrice || 0) * t.sellTrade.quantity,
        turnover: (t.buyTrade.entryPrice * t.buyTrade.quantity + t.sellTrade.entryPrice * t.sellTrade.quantity) + ((t.buyTrade.exitPrice || 0) * t.buyTrade.quantity + (t.sellTrade.exitPrice || 0) * t.sellTrade.quantity),
        profitLoss: t.totalProfitLoss,
        profitLossPercent: t.totalProfitLossPercent,
          buyCharges,
          sellCharges,
          totalCharges: pairTotalCharges,
          netProfitAfterCharges: (t.totalProfitLoss || 0) - pairTotalCharges,
          status: 'CLOSED',
        };
      }),
      stockAnalytics: this.calculateStockAnalytics(trades),
      timeAnalytics: this.calculateTimeAnalytics(trades),
      exitAnalytics: this.calculateExitAnalytics(trades),
      transactionAnalytics: this.calculateTransactionAnalytics(trades),
      equityCurve: this.calculateEquityCurve(trades),
    };
  }

  async getAIAnalysisReport(symbol: string, limit: number = 1000): Promise<any> {
    const analyses = await this.aiAnalysisService.getAnalysisHistory(symbol, limit);

    const yesCount = analyses.filter((a) => a.decision === 'YES').length;
    const noCount = analyses.filter((a) => a.decision === 'NO').length;
    const totalAnalyses = analyses.length;
    const avgConfidence = analyses.length > 0
      ? analyses.reduce((sum, a) => sum + a.confidence, 0) / analyses.length
      : 0;

    return {
      symbol,
      totalAnalyses,
      decisions: {
        yes: yesCount,
        no: noCount,
        yesPercent: totalAnalyses > 0 ? ((yesCount / totalAnalyses) * 100).toFixed(2) : '0.00',
      },
      averageConfidence: avgConfidence.toFixed(2),
      analyses: analyses.map((a) => ({
        timestamp: a.timestamp,
        decision: a.decision,
        confidence: a.confidence,
        trendStrength: a.trendStrength,
        whipsawProbability: a.whipsawProbability,
        reason: a.reason,
      })),
    };
  }

  async getDailySummary(symbol: string, date?: Date): Promise<any> {
    const reportDate = date || new Date();
    reportDate.setHours(0, 0, 0, 0);

    const trades = await this.simulationService.getCompletedTradePairs(symbol, 1000);
    const dayTrades = trades.filter(
      (t) => new Date(t.pairEntryTime).toDateString() === reportDate.toDateString(),
    );

    const netProfit = dayTrades.reduce((sum, t) => sum + (t.totalProfitLoss || 0), 0);
    const netLoss = dayTrades.reduce((sum, t) => sum + Math.min(0, t.totalProfitLoss || 0), 0);
    const buyProfitLoss = dayTrades.reduce((sum, t) => sum + (t.buyTrade?.profitLoss || 0), 0);
    const sellProfitLoss = dayTrades.reduce((sum, t) => sum + (t.sellTrade?.profitLoss || 0), 0);
    const winningTrades = dayTrades.filter((t) => (t.totalProfitLoss || 0) > 0).length;
    const losingTrades = dayTrades.filter((t) => (t.totalProfitLoss || 0) < 0).length;
    const breakevenTrades = dayTrades.filter((t) => (t.totalProfitLoss || 0) === 0).length;

    return {
      date: reportDate.toISOString().split('T')[0],
      symbol,
      totalTrades: dayTrades.length,
      winningTrades,
      losingTrades,
      breakevenTrades,
      winRate: dayTrades.length > 0 ? ((winningTrades / dayTrades.length) * 100).toFixed(2) : 'N/A',
      netProfit: netProfit.toFixed(2),
      netLoss: netLoss.toFixed(2),
      buyProfitLoss: buyProfitLoss.toFixed(2),
      sellProfitLoss: sellProfitLoss.toFixed(2),
      averageHoldingTimeMinutes: dayTrades.length > 0
        ? Math.round(dayTrades.reduce((sum, t) => sum + (t.holdingTimeMinutes || 0), 0) / dayTrades.length)
        : 0,
      trades: dayTrades,
    };
  }

  exportToJSON(data: any): string {
    return JSON.stringify(data, null, 2);
  }

  exportToCSV(trades: any[]): string {
    if (trades.length === 0) {
      return '';
    }

    const headers = [
      'ID',
      'Entry Time',
      'Exit Time',
      'Holding Time (min)',
      'Buy Entry Price',
      'Buy Exit Price',
      'Sell Entry Price',
      'Sell Exit Price',
      'Total P&L',
      'Total P&L %',
    ];

    const rows = trades.map((t) => [
      t.pairId || t.id,
      t.pairEntryTime,
      t.pairExitTime,
      t.holdingTimeMinutes || '',
      t.buyTrade?.entryPrice || '',
      t.buyTrade?.exitPrice || '',
      t.sellTrade?.entryPrice || '',
      t.sellTrade?.exitPrice || '',
      t.totalProfitLoss?.toFixed(2) || '',
      t.totalProfitLossPercent?.toFixed(2) || '',
    ]);

    const csv = [
      headers.join(','),
      ...rows.map((r) => r.join(',')),
    ].join('\n');

    return csv;
  }

  private calculateStockAnalytics(trades: any[]): any[] {
    const symbolGroups = trades.reduce((acc, t) => {
      if (!acc[t.symbol]) acc[t.symbol] = [];
      acc[t.symbol].push(t);
      return acc;
    }, {});

    return Object.entries(symbolGroups).map(([symbol, symbolTrades]) => {
      const profits = (symbolTrades as any[]).map((t) => Number(t.totalProfitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      const losses = profits.filter((p) => p < 0);
      const grossProfit = wins.reduce((a, b) => a + b, 0);
      const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));

      return {
        symbol,
        trades: (symbolTrades as any[]).length,
        wins: wins.length,
        losses: losses.length,
        winRate: (symbolTrades as any[]).length ? (wins.length / (symbolTrades as any[]).length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit: grossProfit - grossLoss,
        averageHoldingTime: (symbolTrades as any[]).filter((t) => t.holdingTimeMinutes).length
          ? (symbolTrades as any[]).reduce((sum, t) => sum + (t.holdingTimeMinutes || 0), 0) / (symbolTrades as any[]).filter((t) => t.holdingTimeMinutes).length
          : 0,
        bestTrade: Math.max(...profits),
        worstTrade: Math.min(...profits),
      };
    });
  }

  private calculateTimeAnalytics(trades: any[]): any[] {
    const hourGroups = trades.reduce((acc, t) => {
      const hour = new Date(t.pairEntryTime).getHours();
      const hourRange = `${hour}:00-${hour}:59`;
      if (!acc[hourRange]) acc[hourRange] = [];
      acc[hourRange].push(t);
      return acc;
    }, {});

    return Object.entries(hourGroups).map(([hourRange, hourTrades]) => {
      const profits = (hourTrades as any[]).map((t) => Number(t.totalProfitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      const losses = profits.filter((p) => p < 0);
      const grossProfit = wins.reduce((a, b) => a + b, 0);
      const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));

      return {
        hourRange,
        trades: (hourTrades as any[]).length,
        wins: wins.length,
        losses: losses.length,
        winRate: (hourTrades as any[]).length ? (wins.length / (hourTrades as any[]).length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit: grossProfit - grossLoss,
      };
    });
  }

  private calculateExitAnalytics(trades: any[]): any[] {
    const exitReasonGroups = trades.reduce((acc, t) => {
      const buyReason = t.buyTrade?.closeReason || 'UNKNOWN';
      const sellReason = t.sellTrade?.closeReason || 'UNKNOWN';
      if (!acc[buyReason]) acc[buyReason] = [];
      acc[buyReason].push(t);
      if (buyReason !== sellReason) {
        if (!acc[sellReason]) acc[sellReason] = [];
        acc[sellReason].push(t);
      }
      return acc;
    }, {});

    return Object.entries(exitReasonGroups).map(([exitReason, exitTrades]) => {
      const profits = (exitTrades as any[]).map((t) => Number(t.totalProfitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      const losses = profits.filter((p) => p < 0);
      const grossProfit = wins.reduce((a, b) => a + b, 0);
      const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));

      return {
        exitReason,
        trades: (exitTrades as any[]).length,
        wins: wins.length,
        losses: losses.length,
        winRate: (exitTrades as any[]).length ? (wins.length / (exitTrades as any[]).length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit: grossProfit - grossLoss,
      };
    });
  }

  private calculateTransactionAnalytics(trades: any[]): any {
    const turnovers = trades.map((t) => {
      const entryValue = t.buyTrade.entryPrice * t.buyTrade.quantity + t.sellTrade.entryPrice * t.sellTrade.quantity;
      const exitValue = (t.buyTrade.exitPrice || 0) * t.buyTrade.quantity + (t.sellTrade.exitPrice || 0) * t.sellTrade.quantity;
      return entryValue + exitValue;
    });

    return {
      totalTurnover: turnovers.reduce((a, b) => a + b, 0),
      averageTurnover: turnovers.length ? turnovers.reduce((a, b) => a + b, 0) / turnovers.length : 0,
      largestTradeValue: Math.max(...turnovers),
      smallestTradeValue: Math.min(...turnovers),
    };
  }

  private calculateEquityCurve(trades: any[]): any[] {
    let cumulative = 0;
    return trades
      .sort((a, b) => new Date(a.pairEntryTime).getTime() - new Date(b.pairEntryTime).getTime())
      .map((t) => {
        cumulative += Number(t.totalProfitLoss || 0);
        return {
          timestamp: t.pairExitTime,
          profitLoss: cumulative,
        };
      });
  }
}
