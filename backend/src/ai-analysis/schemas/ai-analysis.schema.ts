import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AIAnalysisDocument = AIAnalysis & Document;

@Schema({ collection: 'aiAnalyses', timestamps: true })
export class AIAnalysis {
  @Prop({ required: true })
  symbol: string;

  @Prop({ required: true })
  timestamp: Date;

  @Prop({ required: true, enum: ['YES', 'NO'] })
  decision: string;

  @Prop({ required: true })
  confidence: number;

  @Prop()
  expectedMovePercent?: number;

  @Prop({ required: true })
  trendStrength: number;

  @Prop({ required: true })
  whipsawProbability: number;

  @Prop({ enum: ['TRENDING', 'RANGING', 'VOLATILE', 'UNCLEAR'] })
  marketCondition?: string;

  @Prop()
  stopLossMultiplier?: number;

  @Prop()
  targetMultiplier?: number;

  @Prop({ required: true })
  reason: string;

  @Prop({ type: Object })
  marketSummary: any;

  @Prop({ type: Object })
  marketSnapshot: any;

  @Prop({ required: true })
  openAIResponse: string;
}

export const AIAnalysisSchema = SchemaFactory.createForClass(AIAnalysis);
AIAnalysisSchema.index({ symbol: 1, timestamp: -1 });
