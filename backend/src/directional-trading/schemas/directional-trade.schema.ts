import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DirectionalTradeDocument = DirectionalTrade & Document;

@Schema({ collection: 'directionalTrades', timestamps: true })
export class DirectionalTrade {
  @Prop({ required: true, unique: true })
  tradeId: string;

  @Prop({ required: true })
  symbol: string;

  @Prop()
  symbolName?: string;

  @Prop({ required: true, enum: ['BUY', 'SELL'] })
  direction: string;

  @Prop({ required: true, enum: ['ACTIVE', 'CLOSED'] })
  status: string;

  @Prop({ required: true })
  entryPrice: number;

  @Prop({ required: true })
  quantity: number;

  @Prop()
  inputQuantity?: number;

  @Prop()
  lots?: number;

  @Prop()
  lotSize?: number;

  @Prop()
  isDerivative?: boolean;

  @Prop({ required: true })
  entryTime: Date;

  @Prop({ required: true })
  stopLossPrice: number;

  @Prop({ required: true })
  targetPrice: number;

  @Prop({ required: true })
  atr: number;

  @Prop({ required: true })
  stopLossMultiplier: number;

  @Prop({ required: true })
  targetMultiplier: number;

  @Prop()
  exitPrice?: number;

  @Prop()
  exitTime?: Date;

  @Prop()
  exitReason?: string;

  @Prop()
  profitLoss?: number;

  @Prop()
  profitLossPercent?: number;

  @Prop({ default: 0 })
  extensionCount: number;

  @Prop({ type: [Object], default: [] })
  extensions: any[];

  @Prop()
  lastExtensionTime?: Date;

  @Prop({ default: false })
  extensionTriggered?: boolean;

  @Prop({ type: Object })
  indicatorSnapshot?: any;

  @Prop({ type: Object })
  aiDecision?: any;
}

export const DirectionalTradeSchema = SchemaFactory.createForClass(DirectionalTrade);
DirectionalTradeSchema.index({ symbol: 1, entryTime: -1 });
DirectionalTradeSchema.index({ status: 1 });
