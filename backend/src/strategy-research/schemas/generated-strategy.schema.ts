import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type GeneratedStrategyDocument = GeneratedStrategy & Document;

@Schema({ collection: 'GeneratedStrategies', timestamps: true })
export class GeneratedStrategy {
  @Prop({ required: true, unique: true })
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
  name: string;

  @Prop({ required: true })
  type: string;

  @Prop({ type: Object, required: true })
  strategy: any;

  @Prop({ type: Object, required: true })
  marketFeatures: any;

  @Prop({ required: true })
  aiPromptVersion: string;

  @Prop({ type: Object })
  aiResponse: any;
}

export const GeneratedStrategySchema = SchemaFactory.createForClass(GeneratedStrategy);
GeneratedStrategySchema.index({ jobId: 1 });
GeneratedStrategySchema.index({ stock: 1, createdAt: -1 });