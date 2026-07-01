import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { MarketService } from '../market/market.service';
import { CandleService } from '../candle/candle.service';
import { IndicatorService } from '../indicator/indicator.service';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';
import { SimulationService } from '../simulation/simulation.service';
import { TradeMonitorService } from '../trade-monitor/trade-monitor.service';
import { SettingsService } from '../settings/settings.service';
import { MarketTickDto } from '../common/dtos/market.dto';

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
    private candleService: CandleService,
    private indicatorService: IndicatorService,
    private aiAnalysisService: AIAnalysisService,
    private simulationService: SimulationService,
    private tradeMonitorService: TradeMonitorService,
    private settingsService: SettingsService,
  ) {
    this.analysisInterval = 
      parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15') * 60 * 1000;
  }

  async onModuleInit() {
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
    this.tradeMonitorService.startMonitoring();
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
      // Process tick for candle building
      await this.candleService.processTick(tick);

      // If trade pair is active, monitor it
      if (this.simulationService.hasActiveTradePair()) {
        await this.tradeMonitorService.processTick(tick);
      }
    }
  }

  private async runAnalysisLoop(): Promise<void> {
    while (this.isAnalyzing) {
      try {
        // Check if it's time for analysis
        const now = Date.now();
        if (now - this.lastAnalysisTime >= this.analysisInterval) {
          // Don't analyze if a trade pair is active
          if (!this.simulationService.hasActiveTradePair()) {
            await this.performAnalysis();
            this.lastAnalysisTime = now;
          }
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
      const symbol = this.marketService.getCurrentSymbol();
      this.logger.debug(`Performing analysis for ${symbol}`);

      // Get recent candles
      const candles = await this.candleService.getRecentCandles(symbol, 100);
      if (candles.length < 26) {
        this.logger.debug(`Insufficient candles for analysis: ${candles.length}`);
        return;
      }

      // Calculate indicators
      const indicatorSnapshot = await this.indicatorService.createIndicatorSnapshot(
        symbol,
        candles,
      );
      if (!indicatorSnapshot) {
        return;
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

      if (aiResponse.decision === 'YES') {
        this.logger.log(`AI Decision: YES (Confidence: ${aiResponse.confidence}%)`);

        // Get settings
        const settings = await this.settingsService.getSettings();

        // Create trade pair
        await this.simulationService.createTradePair(
          symbol,
          indicatorSnapshot.price,
          settings.quantity,
          settings.buySLPercent,
          settings.buyTargetPercent,
          settings.sellSLPercent,
          settings.sellTargetPercent,
          marketSummary,
          indicatorSnapshot,
          aiResponse,
        );

        // Start monitoring trades
        this.tradeMonitorService.startMonitoring();
      } else {
        this.logger.debug(
          `AI Decision: NO (Confidence: ${aiResponse.confidence}%) - ${aiResponse.reason}`,
        );
      }
    } catch (error) {
      this.logger.error('Error performing analysis', error);
    }
  }

  async getStatus(): Promise<any> {
    const activePair = this.simulationService.getActiveTradePair();
    const latestAnalysis = await this.aiAnalysisService.getLatestAnalysis(
      this.marketService.getCurrentSymbol(),
    );

    return {
      isAnalyzing: this.isAnalyzing,
      isMonitoring: this.tradeMonitorService.isActive(),
      hasActiveTradePair: this.simulationService.hasActiveTradePair(),
      activeTradePair: activePair,
      latestAnalysis,
      timeUntilNextAnalysis: this.aiAnalysisService.getTimeUntilNextAnalysis(),
    };
  }
}
