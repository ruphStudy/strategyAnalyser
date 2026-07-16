import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { MarketService } from '../market/market.service';
import { IndicatorService } from '../indicator/indicator.service';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';
import { SimulationService } from '../simulation/simulation.service';
import { TradeMonitorService } from '../trade-monitor/trade-monitor.service';
import { SettingsService } from '../settings/settings.service';
import { MarketTickDto } from '../common/dtos/market.dto';
import { MarketStateService } from '../market/market-state.service';

@Injectable()
export class AnalysisOrchestrator implements OnModuleInit, OnModuleDestroy {
  private logger = new Logger('AnalysisOrchestrator');
  private isAnalyzing = false;
  private lastAnalysisTime = 0;
  private analysisInterval: number;
  private ticksToProcess: MarketTickDto[] = [];
  private processingInterval: NodeJS.Timeout | null = null;

  constructor(
    private marketService: MarketService,
    private indicatorService: IndicatorService,
    private aiAnalysisService: AIAnalysisService,
    private simulationService: SimulationService,
    private tradeMonitorService: TradeMonitorService,
    private settingsService: SettingsService,
    private marketStateService: MarketStateService,
  ) {
    this.analysisInterval = 
      parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15') * 60 * 1000;
  }

  async onModuleInit() {
    this.marketService.onTick((tick) => this.processTick(tick));

    await this.simulationService.restoreActiveTradePairsFromDatabase();

    // Close any stale trades from previous days
    const closedStaleCount = await this.simulationService.closeStaleActiveTrades();
    if (closedStaleCount > 0) {
      this.logger.log(`Startup: closed ${closedStaleCount} stale trade pairs from previous days`);
    }

    if (this.simulationService.hasActiveTradePair()) {
      await this.tradeMonitorService.startMonitoring();
      for (const tradePair of this.simulationService.getActiveTradePairs()) {
        this.marketStateService.setActiveTradePair(tradePair, tradePair.symbol);
        await this.tradeMonitorService.processLatestTick(tradePair.symbol);
      }
    }

    // Start the tick processor every 100ms
    this.processingInterval = setInterval(() => {
      this.processPendingTicks().catch((error) => {
        this.logger.error('Error processing ticks', error);
      });
    }, 100);

    this.logger.log('AnalysisOrchestrator initialized');
  }

  async onModuleDestroy() {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
    }
    this.tradeMonitorService.stopMonitoring();
  }

  async startAnalysis(): Promise<void> {
    if (this.isAnalyzing) {
      this.logger.debug('Analysis already running');
      return;
    }

    this.isAnalyzing = true;
    await this.tradeMonitorService.startMonitoring();
    this.logger.log('Analysis started');

    // Start the analysis loop
    this.runAnalysisLoop();
  }

  async stopAnalysis(): Promise<void> {
    this.isAnalyzing = false;
    this.tradeMonitorService.stopMonitoring();
    this.logger.log('Analysis stopped');
  }

  isAnalysisRunning(): boolean {
    return this.isAnalyzing;
  }

  async processTick(tick: MarketTickDto): Promise<void> {
    this.ticksToProcess.push(tick);
  }

  private async processPendingTicks(): Promise<void> {
    if (this.ticksToProcess.length === 0) {
      return;
    }

    const ticks = this.ticksToProcess.splice(0, 100);

    for (const tick of ticks) {
      const symbol = tick.symbol;
      const candles = this.marketStateService.getCandles(100, symbol);
      const indicators = this.indicatorService.calculateIndicatorSnapshot(symbol, candles);
      if (indicators) {
        this.marketStateService.setIndicators(indicators, symbol);
      }

      // If trade pair is active, monitor it
      if (this.simulationService.hasActiveTradePair(symbol)) {
        this.marketStateService.setActiveTradePair(this.simulationService.getActiveTradePair(symbol), symbol);
      }
    }
  }

  private async runAnalysisLoop(): Promise<void> {
    while (this.isAnalyzing) {
      try {
        // Check if it's time for analysis
        const now = Date.now();
        if (now - this.lastAnalysisTime >= this.analysisInterval) {
          await this.performAnalysis();
          this.lastAnalysisTime = now;
        }

        // Sleep for 10 seconds before checking again
        await new Promise((resolve) => setTimeout(resolve, 10000));
      } catch (error) {
        this.logger.error('Error in analysis loop', error);
      }
    }
  }

  private async performAnalysis(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings();

      for (const symbol of settings.watchlist) {
        this.logger.debug(`Performing analysis for ${symbol}`);

        if (this.simulationService.hasActiveTradePair(symbol)) {
          this.logger.debug(`Skipping analysis for ${symbol}; active trade pair exists`);
          continue;
        }

        // Get recent live candles from memory
        const candles = this.marketStateService.getCandles(100, symbol);
        if (candles.length < 26) {
          this.logger.warn(
            `Insufficient candles for ${symbol}: ${candles.length} (need 26 minimum). Analysis skipped.`,
          );
          continue;
        }
        this.logger.log(
          `Analysis for ${symbol}: ${candles.length} candles available, proceeding with AI analysis`,
        );

        // Calculate current live indicators in memory
        const indicatorSnapshot = this.indicatorService.calculateIndicatorSnapshot(
          symbol,
          candles,
        );
        if (!indicatorSnapshot) {
          this.logger.warn(`Indicator calculation failed for ${symbol}; analysis skipped.`);
          continue;
        }
        this.marketStateService.setIndicators(indicatorSnapshot, symbol);

        if (!Number.isFinite(Number(indicatorSnapshot.atr14)) || Number(indicatorSnapshot.atr14) <= 0) {
          this.logger.warn(`Invalid ATR for ${symbol}: ${indicatorSnapshot.atr14}. Analysis skipped.`);
          continue;
        }

        // Prepare market summary for AI
        const marketSummary = {
          price: indicatorSnapshot.price,
          ema20: indicatorSnapshot.ema20,
          ema50: indicatorSnapshot.ema50,
          rsi14: indicatorSnapshot.rsi14,
          atr14: indicatorSnapshot.atr14,
          macd: indicatorSnapshot.macd,
          adx14: indicatorSnapshot.adx14,
          vwap: indicatorSnapshot.vwap,
          averageVolume: indicatorSnapshot.averageVolume,
          averageCandleSize: indicatorSnapshot.averageCandleSize,
          upperWickPercent: indicatorSnapshot.upperWickPercent,
          lowerWickPercent: indicatorSnapshot.lowerWickPercent,
        };

        // Get AI analysis
        const aiResponse = await this.aiAnalysisService.analyzeMarketConditions(
          symbol,
          marketSummary,
        );
        this.marketStateService.setLatestAnalysis(aiResponse, symbol);

        this.logger.log(
          `AI Decision for ${symbol}: ${aiResponse.decision} (Confidence: ${aiResponse.confidence}%, SLx: ${aiResponse.stopLossMultiplier}, TPx: ${aiResponse.targetMultiplier}) - ${aiResponse.reason}`,
        );

        if (aiResponse.decision === 'YES') {
          const hasActiveTradePair = this.simulationService.hasActiveTradePair(symbol);
          this.logger.log(
            `Active Trade Check for ${symbol}: ${hasActiveTradePair ? 'BLOCKED' : 'CLEAR'}`,
          );

          if (hasActiveTradePair) {
            this.logger.warn(`TradePair Creation skipped for ${symbol}: active trade pair already exists`);
            continue;
          }

          const symbolName = await this.resolveSymbolName(symbol);
          const quantityMeta = await this.marketService.resolveOrderQuantity(symbol, settings.quantity, settings.derivativeLots);

          // Create trade pair
          const tradePair = await this.simulationService.createTradePair(
            symbol,
            indicatorSnapshot.price,
            quantityMeta.actualQuantity,
            marketSummary,
            indicatorSnapshot,
            aiResponse,
            symbolName,
            quantityMeta,
          );
          this.marketStateService.setActiveTradePair(tradePair, symbol);
          this.logger.log(`TradePair Created for ${symbol}: ${tradePair.id}`);

          // Start monitoring trades
          await this.tradeMonitorService.startMonitoring();
          await this.tradeMonitorService.processLatestTick(symbol);
          this.logger.log(`Trade Monitor Start for ${symbol}: active=${this.tradeMonitorService.isActive()}`);
        } else {
          this.logger.debug(
            `AI Decision for ${symbol}: NO (Confidence: ${aiResponse.confidence}%) - ${aiResponse.reason}`,
          );
        }
      }
    } catch (error) {
      this.logger.error('Error performing analysis', error);
      throw error;
    }
  }

  private async resolveSymbolName(symbol: string): Promise<string> {
    try {
      const instruments = await this.marketService.searchInstruments(symbol);
      const instrument = instruments.find((item) => item.instrumentKey === symbol) || instruments[0];
      return instrument?.tradingSymbol || symbol.split('|').pop() || symbol;
    } catch (error) {
      this.logger.warn(`Unable to resolve symbol name for ${symbol}`, error);
      return symbol.split('|').pop() || symbol;
    }
  }

  async getStatus(): Promise<any> {
    let activePairs = this.simulationService.getActiveTradePairs();
    if (activePairs.length === 0) {
      activePairs = await this.simulationService.getActiveTradePairsFromDatabase();
    }
    const latestAnalysis = this.marketStateService.getLatestAnalysis();

    return {
      isAnalyzing: this.isAnalyzing,
      isMonitoring: this.tradeMonitorService.isActive(),
      hasActiveTradePair: activePairs.length > 0,
      activeTradePair: activePairs[0] || null,
      activeTradePairs: activePairs,
      latestAnalysis,
      timeUntilNextAnalysis: this.aiAnalysisService.getTimeUntilNextAnalysis(),
    };
  }
}
