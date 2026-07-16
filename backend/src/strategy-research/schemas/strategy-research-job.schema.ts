import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type StrategyResearchJobDocument = StrategyResearchJob & Document;

@Schema({ collection: 'StrategyResearchJobs', timestamps: true })
export class StrategyResearchJob {
  @Prop({ required: true, unique: true })
  jobId: string;

  @Prop({ required: true })
  stock: string;

  @Prop()
  symbolName?: string;

  @Prop({ required: true })
  timeframe: string;

  @Prop({ required: true })
  historicalPeriodDays: number;

  @Prop({ required: true, enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED'] })
  status: string;

  @Prop()
  startedAt?: Date;

  @Prop()
  completedAt?: Date;

  @Prop()
  error?: string;

  @Prop({ default: 0 })
  candleCount: number;

  @Prop({ default: 0 })
  generatedStrategyCount: number;

  @Prop({ default: 'strategy-research-v1' })
  aiPromptVersion: string;
}

export const StrategyResearchJobSchema = SchemaFactory.createForClass(StrategyResearchJob);
StrategyResearchJobSchema.index({ stock: 1, createdAt: -1 });
StrategyResearchJobSchema.index({ status: 1, createdAt: -1 });