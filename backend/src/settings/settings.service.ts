import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApplicationSettings, ApplicationSettingsDocument } from './schemas/application-settings.schema';

export interface SettingsData {
  selectedStock: string;
  quantity: number;
  buySLPercent: number;
  buyTargetPercent: number;
  sellSLPercent: number;
  sellTargetPercent: number;
  aiAnalysisIntervalMinutes: number;
}

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(ApplicationSettings.name)
    private settingsModel: Model<ApplicationSettingsDocument>,
  ) {
    this.initializeDefaultSettings();
  }

  private async initializeDefaultSettings(): Promise<void> {
    const existing = await this.settingsModel.findOne({}).exec();
    if (!existing) {
      await this.settingsModel.create({
        selectedStock: process.env.DEFAULT_STOCK_SYMBOL || 'SBIN-EQ',
        quantity: parseInt(process.env.DEFAULT_STOCK_QUANTITY || '1'),
        buySLPercent: parseFloat(process.env.BUY_SL_PERCENT || '1'),
        buyTargetPercent: parseFloat(process.env.BUY_TARGET_PERCENT || '3'),
        sellSLPercent: parseFloat(process.env.SELL_SL_PERCENT || '1'),
        sellTargetPercent: parseFloat(process.env.SELL_TARGET_PERCENT || '3'),
        aiAnalysisIntervalMinutes: parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15'),
      });
    }
  }

  async getSettings(): Promise<SettingsData> {
    let settings = await this.settingsModel.findOne({}).exec();
    if (!settings) {
      settings = await this.settingsModel.create({
        selectedStock: process.env.DEFAULT_STOCK_SYMBOL || 'SBIN-EQ',
        quantity: parseInt(process.env.DEFAULT_STOCK_QUANTITY || '1'),
        buySLPercent: parseFloat(process.env.BUY_SL_PERCENT || '1'),
        buyTargetPercent: parseFloat(process.env.BUY_TARGET_PERCENT || '3'),
        sellSLPercent: parseFloat(process.env.SELL_SL_PERCENT || '1'),
        sellTargetPercent: parseFloat(process.env.SELL_TARGET_PERCENT || '3'),
        aiAnalysisIntervalMinutes: parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15'),
      });
    }

    return {
      selectedStock: settings.selectedStock,
      quantity: settings.quantity,
      buySLPercent: settings.buySLPercent,
      buyTargetPercent: settings.buyTargetPercent,
      sellSLPercent: settings.sellSLPercent,
      sellTargetPercent: settings.sellTargetPercent,
      aiAnalysisIntervalMinutes: settings.aiAnalysisIntervalMinutes,
    };
  }

  async updateSettings(updateData: Partial<SettingsData>): Promise<SettingsData> {
    const settings = await this.settingsModel.findOneAndUpdate(
      {},
      updateData,
      { new: true, upsert: true },
    ).exec();

    return {
      selectedStock: settings.selectedStock,
      quantity: settings.quantity,
      buySLPercent: settings.buySLPercent,
      buyTargetPercent: settings.buyTargetPercent,
      sellSLPercent: settings.sellSLPercent,
      sellTargetPercent: settings.sellTargetPercent,
      aiAnalysisIntervalMinutes: settings.aiAnalysisIntervalMinutes,
    };
  }
}
