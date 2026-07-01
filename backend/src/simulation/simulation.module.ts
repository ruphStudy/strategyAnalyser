import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SimulationService } from './simulation.service';
import { TradePair, TradePairSchema } from './schemas/trade-pair.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TradePair.name, schema: TradePairSchema },
    ]),
  ],
  providers: [SimulationService],
  exports: [SimulationService],
})
export class SimulationModule {}
