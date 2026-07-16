import { Injectable, Logger } from '@nestjs/common';
import { SimulationService } from '../simulation/simulation.service';
import { MarketTickDto } from '../common/dtos/market.dto';
import { MarketStateService } from '../market/market-state.service';
import { MarketService } from '../market/market.service';
import { MarketHoursUtil } from '../common/utils/market-hours.util';

@Injectable()
export class TradeMonitorService {
  private logger = new Logger('TradeMonitorService');
  private isMonitoring = false;
  private isTickCallbackRegistered = false;
  private marketCloseCheckInterval: NodeJS.Timeout | null = null;
  private lastMarketCloseCheck = 0;

  constructor(
    private simulationService: SimulationService,
    private marketStateService: MarketStateService,
    private marketService: MarketService,
  ) {}

  async startMonitoring(): Promise<void> {
    if (!this.isTickCallbackRegistered) {
      this.marketService.onTick((tick) => this.processTick(tick));
      this.isTickCallbackRegistered = true;
      this.logger.log('Trade Monitor Started: live market tick callback registered');
    }

    if (this.isMonitoring) {
      this.logger.log('Trade Monitor Start: already running');
    } else {
      this.isMonitoring = true;
      this.logger.log('Trade Monitor Started');
    }

    // Start market close check interval (check every minute)
    if (!this.marketCloseCheckInterval) {
      this.marketCloseCheckInterval = setInterval(() => {
        this.checkMarketClose().catch((error) => {
          this.logger.error('Error checking market close', error);
        });
      }, 60000); // Check every 60 seconds
      this.logger.log('Market Close Check: periodic check started (every 60 seconds)');
    }

    for (const activePair of this.simulationService.getActiveTradePairs()) {
      await this.marketService.ensureSubscribed(activePair.symbol);
      this.logger.log(`Subscription Started for ${activePair.symbol}: trade monitor active for ${activePair.id}`);
    }
  }

  stopMonitoring(): void {
    this.isMonitoring = false;
    
    if (this.marketCloseCheckInterval) {
      clearInterval(this.marketCloseCheckInterval);
      this.marketCloseCheckInterval = null;
      this.logger.log('Market Close Check: periodic check stopped');
    }
    
    this.logger.log('Trade monitor stopped');
  }

  isActive(): boolean {
    return this.isMonitoring;
  }

  async processTick(tick: MarketTickDto): Promise<void> {
    if (!this.isMonitoring) {
      return;
    }

    this.logger.debug(`Market Tick Received by Trade Monitor for ${tick.symbol}`);
    this.logger.debug(`Current Market Price for ${tick.symbol}: ${tick.price}`);

    const activePair = this.simulationService.getActiveTradePair(tick.symbol);
    if (!activePair || activePair.status !== 'ACTIVE') {
      return;
    }

    // Only process ticks for the current symbol
    if (tick.symbol !== activePair.symbol) {
      return;
    }

    const currentPrice = tick.price;

    // Check BUY trade
    if (activePair.buyTrade.status === 'ACTIVE') {
      this.logger.debug(
        `BUY Evaluation for ${activePair.symbol}: price=${currentPrice}, target=${activePair.buyTrade.targetPrice}, stopLoss=${activePair.buyTrade.stopLossPrice}`,
      );
      const buyStatus = this.simulationService.updateTradePrice(activePair.buyTrade.id, currentPrice);

      if (buyStatus === 'SL_HIT') {
        await this.simulationService.closeTrade(activePair.buyTrade.id, currentPrice, 'SL_HIT');
        this.logger.log(`BUY Completed for ${activePair.symbol}: ${activePair.buyTrade.id} SL_HIT at ${currentPrice}`);
      } else if (buyStatus === 'TARGET_HIT') {
        await this.simulationService.closeTrade(activePair.buyTrade.id, currentPrice, 'TARGET_HIT');
        this.logger.log(`BUY Completed for ${activePair.symbol}: ${activePair.buyTrade.id} TARGET_HIT at ${currentPrice}`);
      }
    }

    // Check SELL trade
    if (activePair.sellTrade.status === 'ACTIVE') {
      this.logger.debug(
        `SELL Evaluation for ${activePair.symbol}: price=${currentPrice}, target=${activePair.sellTrade.targetPrice}, stopLoss=${activePair.sellTrade.stopLossPrice}`,
      );
      const sellStatus = this.simulationService.updateTradePrice(activePair.sellTrade.id, currentPrice);

      if (sellStatus === 'SL_HIT') {
        await this.simulationService.closeTrade(activePair.sellTrade.id, currentPrice, 'SL_HIT');
        this.logger.log(`SELL Completed for ${activePair.symbol}: ${activePair.sellTrade.id} SL_HIT at ${currentPrice}`);
      } else if (sellStatus === 'TARGET_HIT') {
        await this.simulationService.closeTrade(activePair.sellTrade.id, currentPrice, 'TARGET_HIT');
        this.logger.log(`SELL Completed for ${activePair.symbol}: ${activePair.sellTrade.id} TARGET_HIT at ${currentPrice}`);
      }
    }

    this.marketStateService.setActiveTradePair(this.simulationService.getActiveTradePair(tick.symbol), tick.symbol);
  }

  async processLatestTick(symbol?: string): Promise<void> {
    const latestTick = this.marketStateService.getLatestTick(symbol);
    if (!latestTick) {
      return;
    }

    await this.processTick(latestTick);
    this.marketStateService.setActiveTradePair(this.simulationService.getActiveTradePair(latestTick.symbol), latestTick.symbol);
  }

  /**
   * Check if market is closed and auto-close all active trades
   * Called periodically every minute
   */
  private async checkMarketClose(): Promise<void> {
    // Only check once per day (after we've detected market close)
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    
    if (now - this.lastMarketCloseCheck < oneDayMs) {
      return;
    }

    if (!MarketHoursUtil.isMarketClosed()) {
      return;
    }

    this.logger.log('Market Close Detected: auto-closing all active trades');
    this.lastMarketCloseCheck = now;

    const activePairs = this.simulationService.getActiveTradePairs();
    
    if (activePairs.length === 0) {
      this.logger.log('Market Close: no active trades to close');
      return;
    }

    for (const tradePair of activePairs) {
      try {
        // Get the latest known price for this symbol
        const latestTick = this.marketStateService.getLatestTick(tradePair.symbol);
        const lastPrice = latestTick?.price 
          || tradePair.indicatorSnapshot?.price 
          || tradePair.marketSnapshot?.price 
          || tradePair.buyTrade.entryPrice;

        await this.simulationService.closeTradePairAtMarketClose(tradePair, lastPrice);
        
        // Update market state
        this.marketStateService.setActiveTradePair(null, tradePair.symbol);
      } catch (error) {
        this.logger.error(`Failed to close trade pair ${tradePair.id} at market close`, error);
      }
    }

    this.logger.log(`Market Close: auto-closed ${activePairs.length} trade pairs`);
  }
}
