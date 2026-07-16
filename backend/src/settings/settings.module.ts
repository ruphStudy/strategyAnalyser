import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsService } from './settings.service';
import { SettingsController } from './settings.controller';
import { ApplicationSettings, ApplicationSettingsSchema } from './schemas/application-settings.schema';
import { MarketModule } from '../market/market.module';

@Module({
  imports: [
    MarketModule,
    MongooseModule.forFeature([
      { name: ApplicationSettings.name, schema: ApplicationSettingsSchema },
    ]),
  ],
  providers: [SettingsService],
  controllers: [SettingsController],
  exports: [SettingsService],
})
export class SettingsModule {}
