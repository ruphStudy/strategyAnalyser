import { Controller, Get, Param } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  async getDashboard(): Promise<any> {
    return this.dashboardService.getDashboardData();
  }

  @Get('trade-history/:symbol')
  async getTradeHistory(@Param('symbol') symbol: string): Promise<any[]> {
    return this.dashboardService.getTradeHistory(symbol, 50);
  }

  @Get('ai-history/:symbol')
  async getAIHistory(@Param('symbol') symbol: string): Promise<any[]> {
    return this.dashboardService.getAIHistory(symbol, 50);
  }

  @Get('daily-report/:symbol')
  async getDailyReport(@Param('symbol') symbol: string): Promise<any> {
    return this.dashboardService.getDailyReport(symbol);
  }
}
