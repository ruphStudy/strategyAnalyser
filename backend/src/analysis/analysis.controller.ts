import { Controller, Post, Get } from '@nestjs/common';
import { AnalysisOrchestrator } from './analysis.orchestrator';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisOrchestrator: AnalysisOrchestrator) {}

  @Get('status')
  async getStatus(): Promise<any> {
    return this.analysisOrchestrator.getStatus();
  }

  @Post('start')
  async startAnalysis(): Promise<{ message: string }> {
    await this.analysisOrchestrator.startAnalysis();
    return { message: 'Analysis started' };
  }

  @Post('stop')
  async stopAnalysis(): Promise<{ message: string }> {
    await this.analysisOrchestrator.stopAnalysis();
    return { message: 'Analysis stopped' };
  }

  @Get('is-running')
  isRunning(): { isRunning: boolean } {
    return { isRunning: this.analysisOrchestrator.isAnalysisRunning() };
  }
}
