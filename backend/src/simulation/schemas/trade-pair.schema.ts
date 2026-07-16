import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type TradePairDocument = TradePair & Document;

@Schema({ timestamps: true })
export class TradePair {
  @Prop({ required: true, unique: true })
  pairId: string;

  @Prop({ required: true })
  symbol: string;

  @Prop()
  symbolName?: string;

  @Prop({ required: true, enum: ['ACTIVE', 'CLOSED'] })
  status: string;

  @Prop({ required: true, type: Object })
  buyTrade: any;

  @Prop({ required: true, type: Object })
  sellTrade: any;

  @Prop({ required: true })
  pairEntryTime: Date;

  @Prop()
  pairExitTime?: Date;

  @Prop()
  totalProfitLoss?: number;

  @Prop()
  totalProfitLossPercent?: number;

  @Prop()
  holdingTimeMinutes?: number;

  @Prop({ type: Object })
  marketSnapshot?: any;

  @Prop({ type: Object })
  indicatorSnapshot?: any;

  @Prop({ type: Object })
  aiAnalysis?: any;
}

export const TradePairSchema = SchemaFactory.createForClass(TradePair);
TradePairSchema.index({ symbol: 1, pairEntryTime: -1 });
TradePairSchema.index({ status: 1 });
