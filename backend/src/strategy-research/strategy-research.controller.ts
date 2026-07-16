import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CreateStrategyResearchDto, UpdateStrategyStatusDto } from './dtos/create-strategy-research.dto';
import { StrategyResearchService } from './strategy-research.service';

@Controller('strategy-research')
export class StrategyResearchController {
  constructor(private readonly strategyResearchService: StrategyResearchService) {}

  @Post('run')
  runResearch(@Body() dto: CreateStrategyResearchDto): Promise<any> {
    return this.strategyResearchService.runResearch(dto);
  }

  @Get('jobs')
  getHistory(@Query('stock') stock?: string): Promise<any[]> {
    return this.strategyResearchService.getHistory(stock);
  }

  @Get('jobs/:jobId')
  getJob(@Param('jobId') jobId: string): Promise<any> {
    return this.strategyResearchService.getJob(jobId);
  }

  @Get('library')
  getLibrary(@Query('stock') stock?: string, @Query('status') status?: string): Promise<any[]> {
    return this.strategyResearchService.getLibrary(stock, status);
  }

  @Get('library/active/:stock')
  getActiveStrategy(@Param('stock') stock: string): Promise<any> {
    return this.strategyResearchService.getActiveStrategy(stock);
  }

  @Patch('library/:libraryId/status')
  updateLibraryStatus(
    @Param('libraryId') libraryId: string,
    @Body() dto: UpdateStrategyStatusDto,
  ): Promise<any> {
    return this.strategyResearchService.updateLibraryStatus(libraryId, dto.status);
  }

  @Get('backtests/:strategyId')
  getBacktestReport(@Param('strategyId') strategyId: string): Promise<any> {
    return this.strategyResearchService.getBacktestReport(strategyId);
  }

  @Get('evolution/:stock')
  getEvolution(@Param('stock') stock: string): Promise<any[]> {
    return this.strategyResearchService.getEvolution(stock);
  }
}