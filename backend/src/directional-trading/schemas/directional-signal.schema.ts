import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DirectionalSignalDocument = DirectionalSignal & Document;

@Schema({ collection: 'directionalSignals', timestamps: true })
export class DirectionalSignal {
  @Prop({ required: true })
  symbol: string;

  @Prop()
  symbolName?: string;

  @Prop({ required: true, enum: ['BUY', 'SELL', 'WAIT'] })
  decision: string;

  @Prop({ required: true })
  confidence: number;

  @Prop()
  riskProfile?: string;

  @Prop({ required: true })
  reason: string;

  @Prop()
  stopLossMultiplier?: number;

  @Prop()
  targetMultiplier?: number;

  @Prop({ type: Object })
  marketSummary?: any;

  @Prop({ type: Object })
  rawResponse?: any;
}

export const DirectionalSignalSchema = SchemaFactory.createForClass(DirectionalSignal);
DirectionalSignalSchema.index({ symbol: 1, createdAt: -1 });
DirectionalSignalSchema.index({ decision: 1 });
