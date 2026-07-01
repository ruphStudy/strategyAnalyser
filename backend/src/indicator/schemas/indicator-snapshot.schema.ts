import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type IndicatorSnapshotDocument = IndicatorSnapshot & Document;

@Schema({ timestamps: true })
export class IndicatorSnapshot {
  @Prop({ required: true })
  symbol: string;

  @Prop({ required: true })
  timestamp: Date;

  @Prop({ required: true })
  price: number;

  @Prop({ required: true })
  ema20: number;

  @Prop({ required: true })
  ema50: number;

  @Prop({ required: true })
  rsi14: number;

  @Prop({ required: true })
  atr14: number;

  @Prop({ required: true })
  macd: number;

  @Prop({ required: true })
  macdSignal: number;

  @Prop({ required: true })
  macdHistogram: number;

  @Prop({ required: true })
  adx14: number;

  @Prop({ required: true })
  vwap: number;

  @Prop({ required: true })
  averageVolume: number;

  @Prop({ required: true })
  averageCandleSize: number;

  @Prop({ required: true })
  upperWickPercent: number;

  @Prop({ required: true })
  lowerWickPercent: number;
}

export const IndicatorSnapshotSchema = SchemaFactory.createForClass(IndicatorSnapshot);
IndicatorSnapshotSchema.index({ symbol: 1, timestamp: -1 });
