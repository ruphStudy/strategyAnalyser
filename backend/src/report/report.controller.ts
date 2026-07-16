import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { ReportService } from './report.service';

@Controller('reports')
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  @Get('trade-history/:symbol')
  async getTradeHistoryReport(
    @Param('symbol') symbol: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ): Promise<any> {
    return this.reportService.getTradeHistoryReport(symbol, 1000, dateFrom, dateTo);
  }

  @Get('ai-analysis/:symbol')
  async getAIAnalysisReport(@Param('symbol') symbol: string): Promise<any> {
    return this.reportService.getAIAnalysisReport(symbol);
  }

  @Get('daily-summary/:symbol')
  async getDailySummary(@Param('symbol') symbol: string): Promise<any> {
    return this.reportService.getDailySummary(symbol);
  }

  @Get('trade-history/:symbol/export/json')
  async exportTradeHistoryJSON(
    @Param('symbol') symbol: string,
    @Res() response: Response,
  ): Promise<void> {
    const report = await this.reportService.getTradeHistoryReport(symbol);
    const json = this.reportService.exportToJSON(report);
    
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Content-Disposition', `attachment; filename="trade-history-${symbol}.json"`);
    response.send(json);
  }

  @Get('trade-history/:symbol/export/csv')
  async exportTradeHistoryCSV(
    @Param('symbol') symbol: string,
    @Res() response: Response,
  ): Promise<void> {
    const report = await this.reportService.getTradeHistoryReport(symbol);
    const csv = this.reportService.exportToCSV(report.trades);
    
    response.setHeader('Content-Type', 'text/csv');
    response.setHeader('Content-Disposition', `attachment; filename="trade-history-${symbol}.csv"`);
    response.send(csv);
  }
}
