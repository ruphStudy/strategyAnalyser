import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AIAnalysisService } from '../ai-analysis/ai-analysis.service';
import { IndicatorService } from '../indicator/indicator.service';
import { MarketStateService } from '../market/market-state.service';
import { MarketService } from '../market/market.service';
import { MarketTickDto } from '../common/dtos/market.dto';
import { BrokerageCalculatorService } from '../common/services/brokerage-calculator.service';
import { DirectionalSettings, DirectionalSettingsDocument } from './schemas/directional-settings.schema';
import { DirectionalSignal, DirectionalSignalDocument } from './schemas/directional-signal.schema';
import { DirectionalTrade, DirectionalTradeDocument } from './schemas/directional-trade.schema';

const DEFAULT_SYMBOL = 'NSE_EQ|INE848E01016';
const MAX_WATCHLIST_SIZE = 25;

@Injectable()
export class DirectionalTradingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DirectionalTradingService.name);
  private running = false;
  private loop: NodeJS.Timeout | null = null;
  private marketCloseLoop: NodeJS.Timeout | null = null;
  private tickRegistered = false;

  constructor(
    @InjectModel(DirectionalSettings.name) private settingsModel: Model<DirectionalSettingsDocument>,
    @InjectModel(DirectionalSignal.name) private signalModel: Model<DirectionalSignalDocument>,
    @InjectModel(DirectionalTrade.name) private tradeModel: Model<DirectionalTradeDocument>,
    private readonly marketService: MarketService,
    private readonly marketStateService: MarketStateService,
    private readonly indicatorService: IndicatorService,
    private readonly aiAnalysisService: AIAnalysisService,
    private readonly brokerageCalculator: BrokerageCalculatorService,
  ) {}

  async onModuleInit(): Promise<void> {
    const settings = await this.getSettings();
    await this.marketService.setWatchlist(settings.watchlist);
    if (!this.tickRegistered) {
      this.marketService.onTick((tick) => this.processTick(tick));
      this.tickRegistered = true;
    }
    await this.start();
  }

  onModuleDestroy(): void {
    this.stop();
  }

  async start(): Promise<any> {
    if (this.running) return { running: true };
    this.running = true;
    const settings = await this.getSettings();
    await this.marketService.setWatchlist(settings.watchlist);
    this.loop = setInterval(() => this.runAnalysis().catch((error) => this.logger.error('Directional analysis failed', error)), settings.analysisIntervalMinutes * 60 * 1000);
    this.marketCloseLoop = setInterval(() => this.squareOffAtMarketClose().catch((error) => this.logger.error('Directional market close failed', error)), 30000);
    await this.runAnalysis();
    return { running: true };
  }

  stop(): any {
    this.running = false;
    if (this.loop) clearInterval(this.loop);
    if (this.marketCloseLoop) clearInterval(this.marketCloseLoop);
    this.loop = null;
    this.marketCloseLoop = null;
    return { running: false };
  }

  async getSettings(): Promise<any> {
    let settings = await this.settingsModel.findOne({}).exec();
    if (!settings) {
      settings = await this.settingsModel.create(this.defaultSettings());
    }
    return settings;
  }

  async updateSettings(body: any): Promise<any> {
    const watchlist = Array.from(new Set((Array.isArray(body.watchlist) && body.watchlist.length > 0 ? body.watchlist : [body.selectedSymbol || DEFAULT_SYMBOL]).filter((symbol: any) => typeof symbol === 'string' && symbol.includes('|')))).slice(0, MAX_WATCHLIST_SIZE);
    const payload = {
      enabled: body.enabled ?? true,
      selectedSymbol: watchlist[0] || DEFAULT_SYMBOL,
      watchlist: watchlist.length > 0 ? watchlist : [DEFAULT_SYMBOL],
      quantity: Number(body.quantity) > 0 ? Number(body.quantity) : 1,
      derivativeLots: Number(body.derivativeLots) > 0 ? Number(body.derivativeLots) : 1,
      analysisIntervalMinutes: Number(body.analysisIntervalMinutes) > 0 ? Number(body.analysisIntervalMinutes) : 10,
      minimumAIConfidence: Number(body.minimumAIConfidence) >= 0 ? Number(body.minimumAIConfidence) : 60,
      autoTrade: body.autoTrade ?? true,
      autoExtension: body.autoExtension ?? true,
      extensionTriggerPercent: Number(body.extensionTriggerPercent) > 0 ? Number(body.extensionTriggerPercent) : 80,
      autoSquareOffTime: typeof body.autoSquareOffTime === 'string' && body.autoSquareOffTime ? body.autoSquareOffTime : '14:55',
    };
    const settings = await this.settingsModel.findOneAndUpdate({}, payload, { new: true, upsert: true }).exec();
    await this.marketService.setWatchlist(settings.watchlist);
    return settings;
  }

  async getDashboard(): Promise<any> {
    const settings = await this.getSettings();
    const cards = await Promise.all(settings.watchlist.map(async (symbol: string) => {
      const state = this.marketStateService.getSnapshot(symbol);
      const activeTrade = await this.tradeModel.findOne({ symbol, status: 'ACTIVE' }).sort({ entryTime: -1 }).exec();
      const latestSignal = await this.signalModel.findOne({ symbol }).sort({ createdAt: -1 }).exec();
      return { symbol, currentPrice: state.currentPrice, indicators: state.indicators, currentPosition: activeTrade?.direction || latestSignal?.decision || 'WAIT', activeTrade, latestSignal, nextAIAnalysis: settings.analysisIntervalMinutes };
    }));
    return { running: this.running, settings, cards };
  }

  async getReports(dateFrom?: string, dateTo?: string): Promise<any> {
    const allTrades = await this.tradeModel.find({ status: 'CLOSED' }).sort({ entryTime: -1 }).exec();
    let trades = allTrades;
    if (dateFrom) {
      const fromDate = new Date(dateFrom);
      fromDate.setHours(0, 0, 0, 0);
      trades = trades.filter((t) => new Date(t.entryTime) >= fromDate);
    }
    if (dateTo) {
      const toDate = new Date(dateTo);
      toDate.setHours(23, 59, 59, 999);
      trades = trades.filter((t) => new Date(t.entryTime) <= toDate);
    }
    const profits = trades.map((trade) => Number(trade.profitLoss || 0));
    const wins = profits.filter((pnl) => pnl > 0);
    const losses = profits.filter((pnl) => pnl < 0);
    const grossProfit = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const netProfit = profits.reduce((a, b) => a + b, 0);
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
    const streaks = this.calculateStreaks(trades);
    const totalExtensions = trades.reduce((sum, trade) => sum + Number(trade.extensionCount || 0), 0);
    const enrichedTrades = trades.map((trade) => this.enrichTradeForReport(trade));
    const totalCharges = enrichedTrades.reduce((sum, t) => sum + (t.charges || 0), 0);
    const netProfitAfterCharges = netProfit - totalCharges;
    
    return {
      summary: {
        totalTrades: trades.length,
        winningTrades: wins.length,
        losingTrades: losses.length,
        buyTrades: trades.filter((trade) => trade.direction === 'BUY').length,
        sellTrades: trades.filter((trade) => trade.direction === 'SELL').length,
        winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit,
        averageProfit: wins.length ? grossProfit / wins.length : 0,
        averageLoss: losses.length ? grossLoss / losses.length : 0,
        profitFactor,
        averageHoldingTime: this.averageHoldingTime(trades),
        longestWinningStreak: streaks.longestWinStreak,
        longestLosingStreak: streaks.longestLossStreak,
        extensionCount: totalExtensions,
        averageExtensionsPerTrade: trades.length ? totalExtensions / trades.length : 0,
        trailingStopExits: trades.filter((trade) => trade.exitReason === 'TRAILING_STOP_HIT').length,
        marketCloseExits: trades.filter((trade) => trade.exitReason === 'MARKET_CLOSE').length,
        targetExits: trades.filter((trade) => trade.exitReason === 'TARGET_HIT').length,
        stopLossExits: trades.filter((trade) => trade.exitReason === 'SL_HIT').length,
        totalCharges,
        netProfitAfterCharges,
        chargesAsPercentOfGrossProfit: Math.abs(netProfit) > 0 ? (totalCharges / Math.abs(netProfit)) * 100 : 0,
      },
      trades: enrichedTrades,
      stockAnalytics: this.calculateStockAnalytics(trades),
      confidenceAnalytics: this.calculateConfidenceAnalytics(trades),
      timeAnalytics: this.calculateTimeAnalytics(trades),
      exitAnalytics: this.calculateExitAnalytics(trades),
      transactionAnalytics: this.calculateTransactionAnalytics(trades),
      equityCurve: this.calculateEquityCurve(trades),
    };
  }

  private enrichTradeForReport(trade: DirectionalTradeDocument): any {
    const entryValue = trade.entryPrice * trade.quantity;
    const exitValue = (trade.exitPrice || 0) * trade.quantity;
    const turnover = entryValue + exitValue;
    const holdingTime = trade.exitTime ? (trade.exitTime.getTime() - trade.entryTime.getTime()) / 60000 : 0;
    const charges = this.brokerageCalculator.calculateForLeg(trade.entryPrice, trade.exitPrice, trade.quantity, trade.isDerivative);
    
    return {
      tradeId: trade.tradeId,
      entryTime: trade.entryTime,
      exitTime: trade.exitTime,
      symbol: trade.symbol,
      direction: trade.direction,
      instrumentType: trade.isDerivative ? 'DERIVATIVE' : 'EQUITY',
      inputQuantity: (trade.inputQuantity as number | undefined) ?? trade.quantity,
      lots: (trade.lots as number | undefined) ?? null,
      lotSize: (trade.lotSize as number | undefined) ?? null,
      actualQuantity: trade.quantity,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      quantity: trade.quantity,
      entryValue,
      exitValue,
      turnover,
      holdingTime,
      exitReason: trade.exitReason,
      extensionCount: trade.extensionCount || 0,
      profitLoss: trade.profitLoss,
      profitLossPercent: trade.profitLossPercent,
      charges,
      netProfitAfterCharges: (trade.profitLoss || 0) - charges,
      status: trade.status,
      confidence: trade.aiDecision?.confidence || 0,
    };
  }

  private calculateStreaks(trades: DirectionalTradeDocument[]): any {
    let longestWinStreak = 0;
    let longestLossStreak = 0;
    let currentWinStreak = 0;
    let currentLossStreak = 0;
    
    const sorted = [...trades].sort((a, b) => a.entryTime.getTime() - b.entryTime.getTime());
    
    for (const trade of sorted) {
      const pnl = Number(trade.profitLoss || 0);
      if (pnl > 0) {
        currentWinStreak++;
        currentLossStreak = 0;
        longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
      } else if (pnl < 0) {
        currentLossStreak++;
        currentWinStreak = 0;
        longestLossStreak = Math.max(longestLossStreak, currentLossStreak);
      }
    }
    
    return { longestWinStreak, longestLossStreak };
  }

  private calculateStockAnalytics(trades: DirectionalTradeDocument[]): any[] {
    const byStock = new Map<string, DirectionalTradeDocument[]>();
    
    for (const trade of trades) {
      if (!byStock.has(trade.symbol)) {
        byStock.set(trade.symbol, []);
      }
      byStock.get(trade.symbol)!.push(trade);
    }
    
    const analytics = Array.from(byStock.entries()).map(([symbol, stockTrades]) => {
      const profits = stockTrades.map((t) => Number(t.profitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      const losses = profits.filter((p) => p < 0);
      const grossProfit = wins.reduce((a, b) => a + b, 0);
      const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
      const netProfit = profits.reduce((a, b) => a + b, 0);
      
      return {
        symbol,
        trades: stockTrades.length,
        wins: wins.length,
        losses: losses.length,
        winRate: stockTrades.length ? (wins.length / stockTrades.length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit,
        averageHoldingTime: this.averageHoldingTime(stockTrades),
        averageExtensions: stockTrades.reduce((sum, t) => sum + Number(t.extensionCount || 0), 0) / stockTrades.length,
        bestTrade: Math.max(...profits, 0),
        worstTrade: Math.min(...profits, 0),
      };
    });
    
    return analytics.sort((a, b) => b.netProfit - a.netProfit);
  }

  private calculateConfidenceAnalytics(trades: DirectionalTradeDocument[]): any[] {
    const ranges = [
      { min: 60, max: 69, label: '60-69' },
      { min: 70, max: 79, label: '70-79' },
      { min: 80, max: 89, label: '80-89' },
      { min: 90, max: 100, label: '90-100' },
    ];
    
    return ranges.map((range) => {
      const rangeTrades = trades.filter((t) => {
        const conf = t.aiDecision?.confidence || 0;
        return conf >= range.min && conf <= range.max;
      });
      
      const profits = rangeTrades.map((t) => Number(t.profitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      const losses = profits.filter((p) => p < 0);
      const grossProfit = wins.reduce((a, b) => a + b, 0);
      const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
      
      return {
        range: range.label,
        trades: rangeTrades.length,
        winRate: rangeTrades.length ? (wins.length / rangeTrades.length) * 100 : 0,
        grossProfit,
        grossLoss,
        netProfit: profits.reduce((a, b) => a + b, 0),
      };
    });
  }

  private calculateTimeAnalytics(trades: DirectionalTradeDocument[]): any[] {
    const hours = [
      { start: 9, end: 10, label: '09:15-10:00' },
      { start: 10, end: 11, label: '10:00-11:00' },
      { start: 11, end: 12, label: '11:00-12:00' },
      { start: 12, end: 13, label: '12:00-13:00' },
      { start: 13, end: 14, label: '13:00-14:00' },
      { start: 14, end: 15, label: '14:00-15:00' },
    ];
    
    return hours.map((hour) => {
      const hourTrades = trades.filter((t) => {
        const entryHour = new Date(t.entryTime).getHours();
        return entryHour >= hour.start && entryHour < hour.end;
      });
      
      const profits = hourTrades.map((t) => Number(t.profitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      
      return {
        timeRange: hour.label,
        trades: hourTrades.length,
        winRate: hourTrades.length ? (wins.length / hourTrades.length) * 100 : 0,
        netProfit: profits.reduce((a, b) => a + b, 0),
        averageHoldingTime: this.averageHoldingTime(hourTrades),
      };
    });
  }

  private calculateExitAnalytics(trades: DirectionalTradeDocument[]): any[] {
    const exitReasons = ['TARGET_HIT', 'TRAILING_STOP_HIT', 'SL_HIT', 'MARKET_CLOSE'];
    
    return exitReasons.map((reason) => {
      const reasonTrades = trades.filter((t) => t.exitReason === reason);
      const profits = reasonTrades.map((t) => Number(t.profitLoss || 0));
      const wins = profits.filter((p) => p > 0);
      const losses = profits.filter((p) => p < 0);
      
      return {
        exitReason: reason,
        trades: reasonTrades.length,
        winRate: reasonTrades.length ? (wins.length / reasonTrades.length) * 100 : 0,
        averageProfit: wins.length ? wins.reduce((a, b) => a + b, 0) / wins.length : 0,
        averageLoss: losses.length ? Math.abs(losses.reduce((a, b) => a + b, 0)) / losses.length : 0,
        netProfit: profits.reduce((a, b) => a + b, 0),
      };
    });
  }

  private calculateTransactionAnalytics(trades: DirectionalTradeDocument[]): any {
    const entryValues = trades.map((t) => t.entryPrice * t.quantity);
    const exitValues = trades.map((t) => (t.exitPrice || 0) * t.quantity);
    const turnovers = trades.map((t, i) => entryValues[i] + exitValues[i]);
    
    return {
      totalTurnover: turnovers.reduce((a, b) => a + b, 0),
      averageTurnover: turnovers.length ? turnovers.reduce((a, b) => a + b, 0) / turnovers.length : 0,
      largestTradeValue: Math.max(...entryValues, 0),
      smallestTradeValue: entryValues.length ? Math.min(...entryValues.filter(v => v > 0)) : 0,
    };
  }

  private calculateEquityCurve(trades: DirectionalTradeDocument[]): any[] {
    const sorted = [...trades].sort((a, b) => a.entryTime.getTime() - b.entryTime.getTime());
    let equity = 0;
    
    return sorted.map((trade) => {
      equity += Number(trade.profitLoss || 0);
      return {
        tradeId: trade.tradeId,
        timestamp: trade.exitTime || trade.entryTime,
        equity,
        profitLoss: trade.profitLoss,
      };
    });
  }

  async getAnalysisHistory(query: any): Promise<any> {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 25)));
    const filter: any = {};
    if (query.symbol) filter.symbol = query.symbol;
    if (query.decision) filter.decision = query.decision;
    if (query.dateFrom || query.dateTo) {
      filter.createdAt = {};
      if (query.dateFrom) filter.createdAt.$gte = new Date(query.dateFrom);
      if (query.dateTo) filter.createdAt.$lte = new Date(query.dateTo);
    }
    const [items, totalRecords, summaryItems] = await Promise.all([
      this.signalModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).exec(),
      this.signalModel.countDocuments(filter).exec(),
      this.signalModel.find(filter).exec(),
    ]);
    const buySignals = summaryItems.filter((item) => item.decision === 'BUY').length;
    const sellSignals = summaryItems.filter((item) => item.decision === 'SELL').length;
    const waitSignals = summaryItems.filter((item) => item.decision === 'WAIT').length;
    const averageConfidence = summaryItems.length ? summaryItems.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / summaryItems.length : 0;
    return { totalRecords, totalPages: Math.ceil(totalRecords / pageSize), currentPage: page, summary: { totalAnalyses: summaryItems.length, buySignals, sellSignals, waitSignals, averageConfidence }, items };
  }

  private async runAnalysis(): Promise<void> {
    if (!this.running) return;
    const settings = await this.getSettings();
    if (!settings.enabled) return;
    for (const symbol of settings.watchlist) {
      const activeTrade = await this.tradeModel.findOne({ symbol, status: 'ACTIVE' }).exec();
      if (activeTrade) continue;
      const candles = this.marketStateService.getCandles(100, symbol);
      if (candles.length < 26) continue;
      const indicators = this.indicatorService.calculateIndicatorSnapshot(symbol, candles);
      if (!indicators || !Number.isFinite(Number(indicators.atr14)) || Number(indicators.atr14) <= 0) continue;
      this.marketStateService.setIndicators(indicators, symbol);
      const marketSummary = this.toMarketSummary(indicators);
      const aiDecision = await this.aiAnalysisService.analyzeDirectionalMarket(symbol, marketSummary);
      await this.signalModel.create({ symbol, decision: aiDecision.decision, confidence: aiDecision.confidence, riskProfile: aiDecision.riskProfile, reason: aiDecision.reason, stopLossMultiplier: aiDecision.stopLossMultiplier, targetMultiplier: aiDecision.targetMultiplier, marketSummary, rawResponse: aiDecision });
      if (settings.autoTrade && aiDecision.confidence >= settings.minimumAIConfidence && (aiDecision.decision === 'BUY' || aiDecision.decision === 'SELL')) {
        const quantityMeta = await this.marketService.resolveOrderQuantity(symbol, settings.quantity, settings.derivativeLots ?? 1);
        await this.openTrade(symbol, quantityMeta.actualQuantity, indicators, aiDecision, quantityMeta);
      }
    }
  }

  private async openTrade(symbol: string, quantity: number, indicators: any, aiDecision: any, quantityMeta?: any): Promise<void> {
    const entryPrice = Number(indicators.price);
    const atr = Number(indicators.atr14);
    const stopPoints = atr * Number(aiDecision.stopLossMultiplier);
    const targetPoints = atr * Number(aiDecision.targetMultiplier);
    const direction = aiDecision.decision;
    await this.tradeModel.create({
      tradeId: `DIR_${Date.now()}`,
      symbol,
      direction,
      status: 'ACTIVE',
      entryPrice,
      quantity,
      inputQuantity: quantityMeta?.inputQuantity,
      lots: quantityMeta?.lots,
      lotSize: quantityMeta?.lotSize,
      isDerivative: quantityMeta?.isDerivative,
      entryTime: new Date(),
      stopLossPrice: direction === 'BUY' ? entryPrice - stopPoints : entryPrice + stopPoints,
      targetPrice: direction === 'BUY' ? entryPrice + targetPoints : entryPrice - targetPoints,
      atr,
      stopLossMultiplier: aiDecision.stopLossMultiplier,
      targetMultiplier: aiDecision.targetMultiplier,
      extensionCount: 0,
      extensions: [],
      indicatorSnapshot: indicators,
      aiDecision,
    });
  }

  private async processTick(tick: MarketTickDto): Promise<void> {
    const trade = await this.tradeModel.findOne({ symbol: tick.symbol, status: 'ACTIVE' }).exec();
    if (!trade) return;
    const price = tick.price;
    if ((trade.direction === 'BUY' && price <= trade.stopLossPrice) || (trade.direction === 'SELL' && price >= trade.stopLossPrice)) {
      const exitReason = this.determineExitReason(trade);
      await this.closeTrade(trade, price, exitReason);
      return;
    }
    if ((trade.direction === 'BUY' && price >= trade.targetPrice) || (trade.direction === 'SELL' && price <= trade.targetPrice)) {
      await this.closeTrade(trade, price, 'TARGET_HIT');
      return;
    }
    const progress = trade.direction === 'BUY' ? (price - trade.entryPrice) / (trade.targetPrice - trade.entryPrice) : (trade.entryPrice - price) / (trade.entryPrice - trade.targetPrice);
    const settings = await this.getSettings();
    if (settings.autoExtension && progress >= Number(settings.extensionTriggerPercent || 80) / 100 && !trade.extensionTriggered) await this.manageOpenTrade(trade, price);
  }

  private async manageOpenTrade(trade: DirectionalTradeDocument, price: number): Promise<void> {
    const now = new Date();
    if (trade.lastExtensionTime && (now.getTime() - trade.lastExtensionTime.getTime()) < 5000) {
      return;
    }
    trade.extensionTriggered = true;
    await trade.save();
    const state = this.marketStateService.getSnapshot(trade.symbol);
    const indicators = state.indicators || this.indicatorService.calculateIndicatorSnapshot(trade.symbol, state.candles);
    if (!indicators) return;
    const decision = await this.aiAnalysisService.manageDirectionalTrade(trade.symbol, this.toMarketSummary(indicators), trade.toObject());
    if (decision.decision === 'EXIT') {
      await this.closeTrade(trade, price, 'AI_EXIT');
      return;
    }
    const oldStopLoss = trade.stopLossPrice;
    const oldTarget = trade.targetPrice;
    const atr = Number(indicators.atr14 || trade.atr);
    const newStopLoss = trade.direction === 'BUY' ? Math.max(trade.stopLossPrice, trade.entryPrice, price - atr * trade.stopLossMultiplier) : Math.min(trade.stopLossPrice, trade.entryPrice, price + atr * trade.stopLossMultiplier);
    const newTarget = trade.direction === 'BUY' ? Math.max(trade.targetPrice, price + atr * decision.targetMultiplier) : Math.min(trade.targetPrice, price - atr * decision.targetMultiplier);
    trade.stopLossPrice = Number(newStopLoss.toFixed(4));
    trade.targetPrice = Number(newTarget.toFixed(4));
    trade.extensionCount = (trade.extensions || []).length + 1;
    trade.extensions.push({ oldStopLoss, newStopLoss: trade.stopLossPrice, oldTarget, newTarget: trade.targetPrice, reason: decision.reason, extensionTime: now });
    trade.lastExtensionTime = now;
    await trade.save();
  }

  private async squareOffAtMarketClose(): Promise<void> {
    const settings = await this.getSettings();
    const [hour, minute] = String(settings.autoSquareOffTime || '14:55').split(':').map(Number);
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    if (now.getHours() !== hour || now.getMinutes() < minute) return;
    const trades = await this.tradeModel.find({ status: 'ACTIVE' }).exec();
    for (const trade of trades) {
      const price = this.marketStateService.getCurrentPrice(trade.symbol) || trade.entryPrice;
      await this.closeTrade(trade, price, 'MARKET_CLOSE');
    }
  }

  private async closeTrade(trade: DirectionalTradeDocument, exitPrice: number, exitReason: string): Promise<void> {
    const pnl = trade.direction === 'BUY' ? (exitPrice - trade.entryPrice) * trade.quantity : (trade.entryPrice - exitPrice) * trade.quantity;
    trade.status = 'CLOSED';
    trade.exitPrice = exitPrice;
    trade.exitTime = new Date();
    trade.exitReason = exitReason;
    trade.profitLoss = pnl;
    trade.profitLossPercent = (pnl / (trade.entryPrice * trade.quantity)) * 100;
    await trade.save();
  }

  private toMarketSummary(indicators: any): any {
    return { price: indicators.price, ema20: indicators.ema20, ema50: indicators.ema50, rsi14: indicators.rsi14, atr14: indicators.atr14, macd: indicators.macd, adx14: indicators.adx14, vwap: indicators.vwap, averageVolume: indicators.averageVolume, averageCandleSize: indicators.averageCandleSize, upperWickPercent: indicators.upperWickPercent, lowerWickPercent: indicators.lowerWickPercent };
  }

  private averageHoldingTime(trades: DirectionalTradeDocument[]): number {
    const closed = trades.filter((trade) => trade.exitTime);
    return closed.length ? closed.reduce((sum, trade) => sum + ((trade.exitTime!.getTime() - trade.entryTime.getTime()) / 60000), 0) / closed.length : 0;
  }

  private maximumDrawdown(profits: number[]): number {
    let equity = 0;
    let peak = 0;
    let maxDrawdown = 0;
    for (const profit of profits) {
      equity += profit;
      peak = Math.max(peak, equity);
      maxDrawdown = Math.max(maxDrawdown, peak - equity);
    }
    return maxDrawdown;
  }

  private determineExitReason(trade: DirectionalTradeDocument): string {
    if (trade.direction === 'BUY' && trade.stopLossPrice > trade.entryPrice) {
      return 'TRAILING_STOP_HIT';
    }
    if (trade.direction === 'SELL' && trade.stopLossPrice < trade.entryPrice) {
      return 'TRAILING_STOP_HIT';
    }
    return 'SL_HIT';
  }

  private defaultSettings(): any {
    return { enabled: true, selectedSymbol: DEFAULT_SYMBOL, watchlist: [DEFAULT_SYMBOL], quantity: 1, derivativeLots: 1, analysisIntervalMinutes: 10, minimumAIConfidence: 60, autoTrade: true, autoExtension: true, extensionTriggerPercent: 80, autoSquareOffTime: '14:55' };
  }
}
