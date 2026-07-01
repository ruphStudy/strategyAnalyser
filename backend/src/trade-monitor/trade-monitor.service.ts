import { Injectable, Logger } from '@nestjs/common';
import { SimulationService } from '../simulation/simulation.service';
import { MarketTickDto } from '../common/dtos/market.dto';

@Injectable()
export class TradeMonitorService {
  private logger = new Logger('TradeMonitorService');
  private isMonitoring = false;

  constructor(private simulationService: SimulationService) {}

  startMonitoring(): void {
    if (this.isMonitoring) {
      this.logger.debug('Trade monitor already running');
      return;
    }

    this.isMonitoring = true;
    this.logger.log('Trade monitor started');
  }

  stopMonitoring(): void {
    this.isMonitoring = false;
    this.logger.log('Trade monitor stopped');
  }

  isActive(): boolean {
    return this.isMonitoring;
  }

  async processTick(tick: MarketTickDto): Promise<void> {
    if (!this.isMonitoring) {
      return;
    }

    const activePair = this.simulationService.getActiveTradePair();
    if (!activePair || activePair.status !== 'ACTIVE') {
      this.stopMonitoring();
      return;
    }

    // Only process ticks for the current symbol
    if (tick.symbol !== activePair.symbol) {
      return;
    }

    const currentPrice = tick.price;

    // Check BUY trade
    if (activePair.buyTrade.status === 'ACTIVE') {
      const buyStatus = this.simulationService.updateTradePrice(activePair.buyTrade.id, currentPrice);

      if (buyStatus === 'SL_HIT') {
        await this.simulationService.closeTrade(activePair.buyTrade.id, currentPrice, 'SL_HIT');
      } else if (buyStatus === 'TARGET_HIT') {
        await this.simulationService.closeTrade(activePair.buyTrade.id, currentPrice, 'TARGET_HIT');
      }
    }

    // Check SELL trade
    if (activePair.sellTrade.status === 'ACTIVE') {
      const sellStatus = this.simulationService.updateTradePrice(activePair.sellTrade.id, currentPrice);

      if (sellStatus === 'SL_HIT') {
        await this.simulationService.closeTrade(activePair.sellTrade.id, currentPrice, 'SL_HIT');
      } else if (sellStatus === 'TARGET_HIT') {
        await this.simulationService.closeTrade(activePair.sellTrade.id, currentPrice, 'TARGET_HIT');
      }
    }
  }
}
