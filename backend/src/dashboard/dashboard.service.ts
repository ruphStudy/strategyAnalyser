import { Injectable } from '@nestjs/common';
import { MarketService } from '../market/market.service';
import { CandleService } from '../candle/candle.service';
import { IndicatorService } from '../indicator/indicator.service';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';
import { SimulationService } from '../simulation/simulation.service';
import { AnalysisOrchestrator } from '../analysis/analysis.orchestrator';

@Injectable()
export class DashboardService {
  constructor(
    private marketService: MarketService,
    private candleService: CandleService,
    private indicatorService: IndicatorService,
    private aiAnalysisService: AIAnalysisService,
    private simulationService: SimulationService,
    private analysisOrchestrator: AnalysisOrchestrator,
  ) {}

  async getDashboardData(): Promise<any> {
    const symbol = this.marketService.getCurrentSymbol();
    const latestCandles = await this.candleService.getRecentCandles(symbol, 50);
    const latestIndicators = await this.indicatorService.getLatestSnapshot(symbol);
    const latestAnalysis = await this.aiAnalysisService.getLatestAnalysis(symbol);
    const activePair = this.simulationService.getActiveTradePair();
    const analysisStatus = await this.analysisOrchestrator.getStatus();
    const stats = await this.simulationService.getTradePairStats(symbol);

    return {
      symbol,
      currentPrice: latestCandles.length > 0 ? latestCandles[latestCandles.length - 1].close : 0,
      candles: latestCandles,
      indicators: latestIndicators,
      latestAnalysis,
      activeTradePair: activePair,
      analysisStatus: {
        isRunning: analysisStatus.isAnalyzing,
        isMonitoring: analysisStatus.isMonitoring,
        hasActiveTrade: analysisStatus.hasActiveTradePair,
        timeUntilNextAnalysis: analysisStatus.timeUntilNextAnalysis,
      },
      statistics: stats,
    };
  }

  async getTradeHistory(symbol: string, limit: number = 50): Promise<any[]> {
    return this.simulationService.getCompletedTradePairs(symbol, limit);
  }

  async getAIHistory(symbol: string, limit: number = 50): Promise<any[]> {
    return this.aiAnalysisService.getAnalysisHistory(symbol, limit);
  }

  async getDailyReport(symbol: string): Promise<any> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const trades = await this.simulationService.getCompletedTradePairs(symbol, 1000);
    const todaysTrades = trades.filter(
      (t) => new Date(t.pairEntryTime).toDateString() === today.toDateString(),
    );

    const netProfit = todaysTrades.reduce((sum, t) => sum + (t.totalProfitLoss || 0), 0);
    const winningTrades = todaysTrades.filter((t) => (t.totalProfitLoss || 0) > 0).length;
    const losingTrades = todaysTrades.filter((t) => (t.totalProfitLoss || 0) <= 0).length;
    const avgHoldingTime = todaysTrades.length > 0
      ? todaysTrades.reduce((sum, t) => sum + (t.holdingTimeMinutes || 0), 0) / todaysTrades.length
      : 0;

    return {
      date: today.toISOString().split('T')[0],
      totalTrades: todaysTrades.length,
      winningTrades,
      losingTrades,
      winRate: todaysTrades.length > 0 ? ((winningTrades / todaysTrades.length) * 100).toFixed(2) : 0,
      netProfit: netProfit.toFixed(2),
      averageHoldingTime: Math.round(avgHoldingTime),
      trades: todaysTrades,
    };
  }
}
