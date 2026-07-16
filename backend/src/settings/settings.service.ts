import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApplicationSettings, ApplicationSettingsDocument } from './schemas/application-settings.schema';
import { MarketService } from '../market/market.service';

export interface SettingsData {
  selectedStock: string;
  watchlist: string[];
  quantity: number;
  derivativeLots: number;
  buySLPercent: number;
  buyTargetPercent: number;
  sellSLPercent: number;
  sellTargetPercent: number;
  aiAnalysisIntervalMinutes: number;
}

const MAX_WATCHLIST_SIZE = 25;

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(
    @InjectModel(ApplicationSettings.name)
    private settingsModel: Model<ApplicationSettingsDocument>,
    private marketService: MarketService,
  ) {}

  async onModuleInit(): Promise<void> {
    const settings = await this.getSettings();
    await this.marketService.setWatchlist(settings.watchlist);
  }

  private async initializeDefaultSettings(): Promise<void> {
    const existing = await this.settingsModel.findOne({}).exec();
    if (!existing) {
      await this.settingsModel.create({
        selectedStock: this.getDefaultStockSymbol(),
        watchlist: [this.getDefaultStockSymbol()],
        quantity: parseInt(process.env.DEFAULT_STOCK_QUANTITY || '1'),
        derivativeLots: 1,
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
        selectedStock: this.getDefaultStockSymbol(),
        watchlist: [this.getDefaultStockSymbol()],
        quantity: parseInt(process.env.DEFAULT_STOCK_QUANTITY || '1'),
        derivativeLots: 1,
        buySLPercent: parseFloat(process.env.BUY_SL_PERCENT || '1'),
        buyTargetPercent: parseFloat(process.env.BUY_TARGET_PERCENT || '3'),
        sellSLPercent: parseFloat(process.env.SELL_SL_PERCENT || '1'),
        sellTargetPercent: parseFloat(process.env.SELL_TARGET_PERCENT || '3'),
        aiAnalysisIntervalMinutes: parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15'),
      });
    } else if (!this.isInstrumentKey(settings.selectedStock)) {
      settings = await this.settingsModel.findOneAndUpdate(
        {},
        { selectedStock: this.getDefaultStockSymbol(), watchlist: [this.getDefaultStockSymbol()] },
        { new: true },
      ).exec();
    }

    const watchlist = this.normalizeWatchlist(settings.watchlist, settings.selectedStock);
    if (watchlist.length !== settings.watchlist?.length || watchlist[0] !== settings.selectedStock) {
      settings = await this.settingsModel.findOneAndUpdate(
        {},
        { selectedStock: watchlist[0], watchlist },
        { new: true },
      ).exec();
    }

    // Ensure backward compatibility: old records without derivativeLots field
    const quantity = Number(settings.quantity) || 1;
    const derivativeLots = Number((settings as any).derivativeLots) || 1;

    return {
      selectedStock: settings.selectedStock,
      watchlist,
      quantity,
      derivativeLots,
      buySLPercent: settings.buySLPercent,
      buyTargetPercent: settings.buyTargetPercent,
      sellSLPercent: settings.sellSLPercent,
      sellTargetPercent: settings.sellTargetPercent,
      aiAnalysisIntervalMinutes: settings.aiAnalysisIntervalMinutes,
    };
  }

  private getDefaultStockSymbol(): string {
    const configuredSymbol = process.env.DEFAULT_STOCK_SYMBOL || 'NSE_EQ|INE848E01016';
    return this.isInstrumentKey(configuredSymbol) ? configuredSymbol : 'NSE_EQ|INE848E01016';
  }

  private isInstrumentKey(symbol: string): boolean {
    return /^[A-Za-z0-9_: -]+\|[A-Za-z0-9_: -]+$/.test(symbol);
  }

  private normalizeWatchlist(watchlist: string[] | undefined, selectedStock?: string): string[] {
    const candidates = Array.isArray(watchlist) && watchlist.length > 0
      ? watchlist
      : [selectedStock || this.getDefaultStockSymbol()];
    const normalized = Array.from(new Set(candidates.filter((symbol) => this.isInstrumentKey(symbol)))).slice(0, MAX_WATCHLIST_SIZE);
    return normalized.length > 0 ? normalized : [this.getDefaultStockSymbol()];
  }

  async updateSettings(updateData: Partial<SettingsData>): Promise<SettingsData> {
    const currentSettings = await this.getSettings();

    const updatePayload: Partial<SettingsData> = { ...updateData };
    const nextWatchlist = updateData.watchlist
      ? this.normalizeWatchlist(updateData.watchlist, currentSettings.selectedStock)
      : updateData.selectedStock
        ? this.normalizeWatchlist([updateData.selectedStock], currentSettings.selectedStock)
        : currentSettings.watchlist;

    updatePayload.watchlist = nextWatchlist;
    updatePayload.selectedStock = nextWatchlist[0];

    if (nextWatchlist.join('|') !== currentSettings.watchlist.join('|')) {
      await this.marketService.setWatchlist(nextWatchlist);
    }

    const settings = await this.settingsModel.findOneAndUpdate(
      {},
      updatePayload,
      { new: true, upsert: true },
    ).exec();

    const watchlist = this.normalizeWatchlist(settings.watchlist, settings.selectedStock);

    // Ensure backward compatibility: old records without derivativeLots field
    const quantity = Number(settings.quantity) || 1;
    const derivativeLots = Number((settings as any).derivativeLots) || 1;

    return {
      selectedStock: settings.selectedStock,
      watchlist,
      quantity,
      derivativeLots,
      buySLPercent: settings.buySLPercent,
      buyTargetPercent: settings.buyTargetPercent,
      sellSLPercent: settings.sellSLPercent,
      sellTargetPercent: settings.sellTargetPercent,
      aiAnalysisIntervalMinutes: settings.aiAnalysisIntervalMinutes,
    };
  }
}
