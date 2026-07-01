import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIAnalysisService } from './ai-analysis.service';
import { AIAnalysis, AIAnalysisSchema } from './schemas/ai-analysis.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AIAnalysis.name, schema: AIAnalysisSchema },
    ]),
  ],
  providers: [AIAnalysisService],
  exports: [AIAnalysisService],
})
export class AiAnalysisModule {}
