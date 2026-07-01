import { Injectable } from '@nestjs/common';
import { SimulationService } from '../simulation/simulation.service';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';

@Injectable()
export class ReportService {
  constructor(
    private simulationService: SimulationService,
    private aiAnalysisService: AIAnalysisService,
  ) {}

  async getTradeHistoryReport(symbol: string, limit: number = 1000): Promise<any> {
    const trades = await this.simulationService.getCompletedTradePairs(symbol, limit);
    
    return {
      symbol,
      totalTrades: trades.length,
      trades: trades.map((t) => ({
        id: t.pairId,
        entryTime: t.pairEntryTime,
        exitTime: t.pairExitTime,
        holdingTimeMinutes: t.holdingTimeMinutes,
        buyTrade: {
          type: 'BUY',
          entryPrice: t.buyTrade.entryPrice,
          quantity: t.buyTrade.quantity,
          exitPrice: t.buyTrade.exitPrice,
          profitLoss: t.buyTrade.profitLoss,
          profitLossPercent: t.buyTrade.profitLossPercent,
          closeReason: t.buyTrade.closeReason,
        },
        sellTrade: {
          type: 'SELL',
          entryPrice: t.sellTrade.entryPrice,
          quantity: t.sellTrade.quantity,
          exitPrice: t.sellTrade.exitPrice,
          profitLoss: t.sellTrade.profitLoss,
          profitLossPercent: t.sellTrade.profitLossPercent,
          closeReason: t.sellTrade.closeReason,
        },
        totalProfitLoss: t.totalProfitLoss,
        totalProfitLossPercent: t.totalProfitLossPercent,
      })),
    };
  }

  async getAIAnalysisReport(symbol: string, limit: number = 1000): Promise<any> {
    const analyses = await this.aiAnalysisService.getAnalysisHistory(symbol, limit);

    const yesCount = analyses.filter((a) => a.decision === 'YES').length;
    const noCount = analyses.filter((a) => a.decision === 'NO').length;
    const avgConfidence = analyses.length > 0
      ? analyses.reduce((sum, a) => sum + a.confidence, 0) / analyses.length
      : 0;

    return {
      symbol,
      totalAnalyses: analyses.length,
      decisions: {
        yes: yesCount,
        no: noCount,
        yesPercent: ((yesCount / analyses.length) * 100).toFixed(2),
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
    const winningTrades = dayTrades.filter((t) => (t.totalProfitLoss || 0) > 0).length;
    const losingTrades = dayTrades.filter((t) => (t.totalProfitLoss || 0) < 0).length;

    return {
      date: reportDate.toISOString().split('T')[0],
      symbol,
      totalTrades: dayTrades.length,
      winningTrades,
      losingTrades,
      winRate: dayTrades.length > 0 ? ((winningTrades / dayTrades.length) * 100).toFixed(2) : 'N/A',
      netProfit: netProfit.toFixed(2),
      netLoss: netLoss.toFixed(2),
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
}
