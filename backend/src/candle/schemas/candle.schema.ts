import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CandleDocument = Candle & Document;

@Schema({ timestamps: true })
export class Candle {
  @Prop({ required: true })
  symbol: string;

  @Prop({ required: true })
  timestamp: Date;

  @Prop({ required: true })
  open: number;

  @Prop({ required: true })
  high: number;

  @Prop({ required: true })
  low: number;

  @Prop({ required: true })
  close: number;

  @Prop({ required: true })
  volume: number;
}

export const CandleSchema = SchemaFactory.createForClass(Candle);
CandleSchema.index({ symbol: 1, timestamp: -1 });
