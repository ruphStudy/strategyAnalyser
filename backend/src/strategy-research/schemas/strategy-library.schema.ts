import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type StrategyLibraryDocument = StrategyLibrary & Document;

@Schema({ collection: 'StrategyLibrary', timestamps: true })
export class StrategyLibrary {
  @Prop({ required: true, unique: true })
  libraryId: string;

  @Prop({ required: true })
  strategyId: string;

  @Prop({ required: true })
  jobId: string;

  @Prop({ required: true })
  stock: string;

  @Prop()
  symbolName?: string;

  @Prop({ required: true })
  timeframe: string;

  @Prop({ required: true })
  historicalPeriodDays: number;

  @Prop({ required: true })
  generatedDate: Date;

  @Prop({ required: true })
  aiPromptVersion: string;

  @Prop({ type: Object, required: true })
  completeStrategy: any;

  @Prop({ type: Object })
  completeAIResponse: any;

  @Prop({ type: Object, required: true })
  backtestResult: any;

  @Prop({ required: true })
  overallScore: number;

  @Prop({ required: true })
  grade: string;

  @Prop({ type: [String], default: [] })
  strengths: string[];

  @Prop({ type: [String], default: [] })
  weaknesses: string[];

  @Prop({ type: [String], default: [] })
  suggestedImprovements: string[];

  @Prop({ required: true, enum: ['ACTIVE', 'INACTIVE', 'ARCHIVED'], default: 'INACTIVE' })
  status: string;
}

export const StrategyLibrarySchema = SchemaFactory.createForClass(StrategyLibrary);
StrategyLibrarySchema.index({ stock: 1, status: 1 });
StrategyLibrarySchema.index({ stock: 1, generatedDate: -1 });
StrategyLibrarySchema.index({ overallScore: -1 });