import { Controller, Get, Put, Body } from '@nestjs/common';
import { SettingsService, SettingsData } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getSettings(): Promise<SettingsData> {
    return this.settingsService.getSettings();
  }

  @Put()
  async updateSettings(@Body() updateData: Partial<SettingsData>): Promise<SettingsData> {
    return this.settingsService.updateSettings(updateData);
  }
}
