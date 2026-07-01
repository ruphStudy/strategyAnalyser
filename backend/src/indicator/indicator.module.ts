import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IndicatorService } from './indicator.service';
import { IndicatorSnapshot, IndicatorSnapshotSchema } from './schemas/indicator-snapshot.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: IndicatorSnapshot.name, schema: IndicatorSnapshotSchema },
    ]),
  ],
  providers: [IndicatorService],
  exports: [IndicatorService],
})
export class IndicatorModule {}
