import { Controller, Get, Query } from '@nestjs/common';
import { AIAnalysisService } from './ai-analysis.service';

@Controller('ai-analysis')
export class AIAnalysisController {
  constructor(private readonly aiAnalysisService: AIAnalysisService) {}

  @Get('history')
  async getHistory(
    @Query('symbol') symbol?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('decision') decision?: 'YES' | 'NO',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<any> {
    return this.aiAnalysisService.getAnalysisHistoryPage({
      symbol,
      dateFrom,
      dateTo,
      decision,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }
}