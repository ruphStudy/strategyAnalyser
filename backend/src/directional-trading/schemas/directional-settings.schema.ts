import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DirectionalSettingsDocument = DirectionalSettings & Document;

@Schema({ collection: 'directionalSettings', timestamps: true })
export class DirectionalSettings {
  @Prop({ required: true, default: true })
  enabled: boolean;

  @Prop({ required: true })
  selectedSymbol: string;

  @Prop({ required: true, type: [String] })
  watchlist: string[];

  @Prop({ required: true, default: 1 })
  quantity: number;

  @Prop({ default: 1 })
  derivativeLots: number;

  @Prop({ required: true, default: 10 })
  analysisIntervalMinutes: number;

  @Prop({ required: true, default: 60 })
  minimumAIConfidence: number;

  @Prop({ required: true, default: true })
  autoTrade: boolean;

  @Prop({ required: true, default: true })
  autoExtension: boolean;

  @Prop({ required: true, default: 80 })
  extensionTriggerPercent: number;

  @Prop({ required: true, default: '14:55' })
  autoSquareOffTime: string;
}

export const DirectionalSettingsSchema = SchemaFactory.createForClass(DirectionalSettings);
