import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ApplicationSettingsDocument = ApplicationSettings & Document;

@Schema()
export class ApplicationSettings {
  @Prop({ required: true })
  selectedStock: string;

  @Prop({ type: [String], required: true, default: [] })
  watchlist: string[];

  @Prop({ required: true })
  quantity: number;

  @Prop({ default: 1 })
  derivativeLots: number;

  @Prop({ required: true })
  buySLPercent: number;

  @Prop({ required: true })
  buyTargetPercent: number;

  @Prop({ required: true })
  sellSLPercent: number;

  @Prop({ required: true })
  sellTargetPercent: number;

  @Prop({ required: true })
  aiAnalysisIntervalMinutes: number;
}

export const ApplicationSettingsSchema = SchemaFactory.createForClass(ApplicationSettings);
