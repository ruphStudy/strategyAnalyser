import { Injectable } from '@nestjs/common';

export type InstrumentCategory = 'equity' | 'futures' | 'options';

/**
 * BrokerageCalculatorService — single source of truth for transaction cost estimation.
 * Future brokers (Zerodha, Upstox, Groww) can be added without changing report code.
 */
@Injectable()
export class BrokerageCalculatorService {
  detectCategory(isDerivative?: boolean): InstrumentCategory {
    return isDerivative ? 'futures' : 'equity';
  }

  /**
   * Calculate estimated charges for a given turnover and instrument category.
   *  - equity  : turnover × 0.05%
   *  - futures : ₹40 + (turnover × 0.03%)
   *  - options : ₹40 + (premium turnover × 0.10%)
   */
  calculate(turnover: number, category: InstrumentCategory): number {
    switch (category) {
      case 'equity':
        return turnover * 0.0005;
      case 'futures':
        return 40 + turnover * 0.0003;
      case 'options':
        return 40 + turnover * 0.001;
      default:
        return turnover * 0.0005;
    }
  }

  /** Convenience helper for a single trade leg. */
  calculateForLeg(
    entryPrice: number,
    exitPrice: number | undefined,
    quantity: number,
    isDerivative?: boolean,
  ): number {
    const turnover = entryPrice * quantity + (exitPrice || 0) * quantity;
    return this.calculate(turnover, this.detectCategory(isDerivative));
  }
}
