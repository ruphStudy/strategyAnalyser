import { Injectable } from '@nestjs/common';
import { MarketService } from '../market/market.service';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';
import { SimulationService } from '../simulation/simulation.service';
import { AnalysisOrchestrator } from '../analysis/analysis.orchestrator';
import { MarketStateService } from '../market/market-state.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class DashboardService {
  constructor(
    private marketService: MarketService,
    private aiAnalysisService: AIAnalysisService,
    private simulationService: SimulationService,
    private analysisOrchestrator: AnalysisOrchestrator,
    private marketStateService: MarketStateService,
    private settingsService: SettingsService,
  ) {}

  async getDashboardData(): Promise<any> {
    const settings = await this.settingsService.getSettings();
    const symbols = settings.watchlist.length > 0 ? settings.watchlist : [settings.selectedStock];
    const memoryActivePairs = this.simulationService.getActiveTradePairs();
    const databaseActivePairs = memoryActivePairs.length === 0
      ? await this.simulationService.getActiveTradePairsFromDatabase()
      : [];
    const cards = await Promise.all(symbols.map(async (symbol) => {
      const marketState = this.marketStateService.getSnapshot(symbol);
      const stats = await this.simulationService.getTradePairStats(symbol);
      const activeTradePair = marketState.activeTradePair
        ?? this.simulationService.getActiveTradePair(symbol)
        ?? databaseActivePairs.find((pair) => pair.symbol === symbol)
        ?? null;

      return {
        symbol,
        currentPrice: marketState.currentPrice,
        candles: marketState.candles.slice(-50),
        indicators: marketState.indicators,
        latestAnalysis: marketState.latestAnalysis,
        activeTradePair,
        statistics: stats,
      };
    }));
    const primaryCard = cards[0];
    const analysisStatus = await this.analysisOrchestrator.getStatus();

    return {
      symbol: primaryCard?.symbol ?? settings.selectedStock,
      watchlist: symbols,
      cards,
      currentPrice: primaryCard?.currentPrice ?? 0,
      candles: primaryCard?.candles ?? [],
      indicators: primaryCard?.indicators ?? null,
      latestAnalysis: primaryCard?.latestAnalysis ?? null,
      activeTradePair: primaryCard?.activeTradePair ?? null,
      analysisStatus: {
        running: analysisStatus.isAnalyzing,
        isRunning: analysisStatus.isAnalyzing,
        isMonitoring: analysisStatus.isMonitoring,
        hasActiveTrade: analysisStatus.hasActiveTradePair,
        activeTradePairs: analysisStatus.activeTradePairs,
        timeUntilNextAnalysis: analysisStatus.timeUntilNextAnalysis,
      },
      statistics: primaryCard?.statistics ?? null,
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
