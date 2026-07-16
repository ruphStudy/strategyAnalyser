import { Module } from '@nestjs/common';
import { CandleService } from './candle.service';

@Module({
  providers: [CandleService],
  exports: [CandleService],
})
export class CandleModule {}
