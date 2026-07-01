import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type MarketTickDocument = MarketTick & Document;

@Schema({ timestamps: true })
export class MarketTick {
  @Prop({ required: true })
  symbol: string;

  @Prop({ required: true })
  price: number;

  @Prop({ required: true })
  volume: number;

  @Prop()
  bid?: number;

  @Prop()
  ask?: number;

  @Prop({ required: true })
  timestamp: Date;
}

export const MarketTickSchema = SchemaFactory.createForClass(MarketTick);
MarketTickSchema.index({ symbol: 1, timestamp: -1 });
