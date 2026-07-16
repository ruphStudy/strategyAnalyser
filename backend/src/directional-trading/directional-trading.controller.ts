import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { DirectionalTradingService } from './directional-trading.service';

@Controller('directional-trading')
export class DirectionalTradingController {
  constructor(private readonly directionalTradingService: DirectionalTradingService) {}

  @Get('dashboard')
  getDashboard(): Promise<any> {
    return this.directionalTradingService.getDashboard();
  }

  @Get('settings')
  getSettings(): Promise<any> {
    return this.directionalTradingService.getSettings();
  }

  @Put('settings')
  updateSettings(@Body() body: any): Promise<any> {
    return this.directionalTradingService.updateSettings(body);
  }

  @Get('reports')
  getReports(@Query('dateFrom') dateFrom?: string, @Query('dateTo') dateTo?: string): Promise<any> {
    return this.directionalTradingService.getReports(dateFrom, dateTo);
  }

  @Get('analysis')
  getAnalysis(@Query() query: any): Promise<any> {
    return this.directionalTradingService.getAnalysisHistory(query);
  }

  @Post('start')
  start(): Promise<any> {
    return this.directionalTradingService.start();
  }

  @Post('stop')
  stop(): any {
    return this.directionalTradingService.stop();
  }
}
