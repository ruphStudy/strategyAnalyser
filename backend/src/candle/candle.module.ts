import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CandleService } from './candle.service';
import { Candle, CandleSchema } from './schemas/candle.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Candle.name, schema: CandleSchema },
    ]),
  ],
  providers: [CandleService],
  exports: [CandleService],
})
export class CandleModule {}
