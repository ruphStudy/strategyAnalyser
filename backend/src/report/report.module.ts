import { Module } from '@nestjs/common';
import { ReportService } from './report.service';
import { ReportController } from './report.controller';
import { SimulationModule } from '../simulation/simulation.module';
import { AiAnalysisModule } from '../ai-analysis/ai-analysis.module';
import { CommonModule } from '../common/common.module';

@Module({
  imports: [SimulationModule, AiAnalysisModule, CommonModule],
  providers: [ReportService],
  controllers: [ReportController],
  exports: [ReportService],
})
export class ReportModule {}
