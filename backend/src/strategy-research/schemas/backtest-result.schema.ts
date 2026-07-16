import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type BacktestResultDocument = BacktestResult & Document;

@Schema({ collection: 'BacktestResults', timestamps: true })
export class BacktestResult {
  @Prop({ required: true, unique: true })
  backtestId: string;

  @Prop({ required: true })
  jobId: string;

  @Prop({ required: true })
  strategyId: string;

  @Prop({ required: true })
  stock: string;

  @Prop()
  symbolName?: string;

  @Prop({ required: true })
  timeframe: string;

  @Prop({ required: true })
  historicalPeriodDays: number;

  @Prop({ type: Object, required: true })
  metrics: any;

  @Prop({ type: [Object], default: [] })
  trades: any[];

  @Prop({ type: [Object], default: [] })
  monthlyProfit: any[];

  @Prop({ type: [Object], default: [] })
  equityCurve: any[];

  @Prop({ required: true })
  overallScore: number;

  @Prop({ required: true })
  grade: string;

  @Prop({ type: Object })
  aiSelfReview: any;
}

export const BacktestResultSchema = SchemaFactory.createForClass(BacktestResult);
BacktestResultSchema.index({ jobId: 1, overallScore: -1 });
BacktestResultSchema.index({ strategyId: 1 });