import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import OpenAI from 'openai';
import { CandleDto } from '../common/dtos/market.dto';
import { IndicatorService } from '../indicator/indicator.service';
import { HistoricalCandleService } from '../market/providers/historical-candle.service';
import { CreateStrategyResearchDto } from './dtos/create-strategy-research.dto';
import { BacktestResult, BacktestResultDocument } from './schemas/backtest-result.schema';
import { GeneratedStrategy, GeneratedStrategyDocument } from './schemas/generated-strategy.schema';
import { StrategyLibrary, StrategyLibraryDocument } from './schemas/strategy-library.schema';
import { StrategyResearchJob, StrategyResearchJobDocument } from './schemas/strategy-research-job.schema';

const AI_PROMPT_VERSION = 'strategy-research-v1';
const DEFAULT_MODEL = 'gpt-4o-mini';
const INITIAL_CAPITAL = 100000;
const POSITION_SIZE = 10000;
const MAX_RESEARCH_ITERATIONS = 25;
const MAX_AI_REVIEW_CALLS = 5;

interface ResearchStrategy {
  strategyName: string;
  type: string;
  entryRules: string[];
  exitRules: string[];
  stopLossLogic: string;
  targetLogic: string;
  riskReward: string;
  maximumHoldingTime: number;
  applicableMarketCondition: string;
  confidence: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  parentStrategyId?: string;
  generation?: number;
  improvementReason?: string;
  parameters: {
    direction: 'LONG' | 'SHORT';
    entryMode: 'TREND' | 'MOMENTUM' | 'BREAKOUT' | 'MEAN_REVERSION' | 'PULLBACK' | 'RANGE';
    rsiMin?: number;
    rsiMax?: number;
    adxMin?: number;
    volumeMultiplier?: number;
    stopLossAtrMultiplier: number;
    targetAtrMultiplier: number;
    maxHoldingCandles: number;
  };
}

interface EnrichedCandle extends CandleDto {
  indicators: any;
  patterns: string[];
  swingHigh: boolean;
  swingLow: boolean;
}

@Injectable()
export class StrategyResearchService {
  private readonly logger = new Logger(StrategyResearchService.name);
  private readonly openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    maxRetries: 1,
    timeout: Number(process.env.OPENAI_TIMEOUT_MS || 30000),
  });
  private readonly model = process.env.OPENAI_MODEL || DEFAULT_MODEL;

  constructor(
    private readonly historicalCandleService: HistoricalCandleService,
    private readonly indicatorService: IndicatorService,
    @InjectModel(StrategyResearchJob.name)
    private readonly jobModel: Model<StrategyResearchJobDocument>,
    @InjectModel(GeneratedStrategy.name)
    private readonly generatedStrategyModel: Model<GeneratedStrategyDocument>,
    @InjectModel(BacktestResult.name)
    private readonly backtestResultModel: Model<BacktestResultDocument>,
    @InjectModel(StrategyLibrary.name)
    private readonly strategyLibraryModel: Model<StrategyLibraryDocument>,
  ) {}

  async runResearch(dto: CreateStrategyResearchDto): Promise<any> {
    const jobId = `SRJ_${Date.now()}`;
    const job = await this.jobModel.create({
      jobId,
      stock: dto.stock,
      symbolName: dto.symbolName,
      timeframe: dto.timeframe,
      historicalPeriodDays: dto.historicalPeriodDays,
      status: 'RUNNING',
      startedAt: new Date(),
      candleCount: 0,
      generatedStrategyCount: 0,
      aiPromptVersion: AI_PROMPT_VERSION,
    });

    try {
      const candles = await this.historicalCandleService.getHistoricalCandlesForPeriod(
        dto.stock,
        dto.timeframe,
        dto.historicalPeriodDays,
      );
      const minimumCandles = this.getMinimumRequiredCandles(dto.timeframe);
      if (candles.length < minimumCandles) {
        throw new Error(`At least ${minimumCandles} candles are required for ${dto.timeframe} strategy research; received ${candles.length}`);
      }

      const enrichedCandles = this.enrichCandles(dto.stock, candles);
      const marketFeatures = this.buildMarketFeatures(dto.stock, enrichedCandles);
      const generated = [];
      let bestResult: any | null = null;
      let aiReview: any | null = null;
      let reviewCalls = 0;
      let winningStrategyFound = false;

      for (let generation = 1; generation <= MAX_RESEARCH_ITERATIONS && !winningStrategyFound; generation++) {
        const aiResponse = await this.generateStrategyGeneration(dto, marketFeatures, {
          generation,
          bestStrategy: bestResult?.generatedStrategy?.strategy,
          bestBacktestSummary: bestResult ? this.summarizeBacktestResult(bestResult.backtestResult) : null,
          aiReview,
          reviewCallsRemaining: MAX_AI_REVIEW_CALLS - reviewCalls,
        });
        const strategies = this.normalizeStrategies(
          aiResponse,
          generation,
          bestResult?.generatedStrategy?.strategyId,
          aiReview?.howStrategyCanBeImproved || aiResponse?.improvementReason,
        );
        const generationResults = [];

        for (const strategy of strategies) {
          const strategyId = `STR_${Date.now()}_${generation}_${generationResults.length + 1}`;
          const generatedStrategy = await this.generatedStrategyModel.create({
            strategyId,
            jobId,
            stock: dto.stock,
            symbolName: dto.symbolName,
            timeframe: dto.timeframe,
            historicalPeriodDays: dto.historicalPeriodDays,
            name: strategy.strategyName,
            type: strategy.type,
            strategy,
            marketFeatures,
            aiPromptVersion: AI_PROMPT_VERSION,
            aiResponse,
          });

          const backtest = this.backtestStrategy(strategy, enrichedCandles);
          const backtestResult = await this.backtestResultModel.create({
            backtestId: `BTR_${Date.now()}_${generation}_${generationResults.length + 1}`,
            jobId,
            strategyId,
            stock: dto.stock,
            symbolName: dto.symbolName,
            timeframe: dto.timeframe,
            historicalPeriodDays: dto.historicalPeriodDays,
            metrics: backtest.metrics,
            trades: backtest.trades,
            monthlyProfit: backtest.monthlyProfit,
            equityCurve: backtest.equityCurve,
            overallScore: backtest.overallScore,
            grade: backtest.grade,
            aiSelfReview: null,
          });

          const libraryItem = await this.strategyLibraryModel.create({
            libraryId: `LIB_${Date.now()}_${generation}_${generationResults.length + 1}`,
            strategyId,
            jobId,
            stock: dto.stock,
            symbolName: dto.symbolName,
            timeframe: dto.timeframe,
            historicalPeriodDays: dto.historicalPeriodDays,
            generatedDate: new Date(),
            aiPromptVersion: AI_PROMPT_VERSION,
            completeStrategy: strategy,
            completeAIResponse: aiResponse,
            backtestResult: backtestResult.toObject(),
            overallScore: backtest.overallScore,
            grade: backtest.grade,
            strengths: strategy.strengths || [],
            weaknesses: strategy.weaknesses || [],
            suggestedImprovements: [],
            status: 'INACTIVE',
          });

          const result = { generatedStrategy, backtestResult, libraryItem };
          generationResults.push(result);
          generated.push(result);

          if (!bestResult || backtest.overallScore > bestResult.backtestResult.overallScore) {
            bestResult = result;
          }

          if (this.isWinningBacktest(backtest.metrics)) {
            winningStrategyFound = true;
            break;
          }
        }

        if (!winningStrategyFound && generationResults.length > 0 && reviewCalls < MAX_AI_REVIEW_CALLS) {
          const generationBest = generationResults.sort((a, b) => b.backtestResult.overallScore - a.backtestResult.overallScore)[0];
          aiReview = await this.reviewStrategy(
            dto.stock,
            generationBest.generatedStrategy.strategy,
            { metrics: generationBest.backtestResult.metrics },
            marketFeatures,
          );
          reviewCalls += 1;

          await this.backtestResultModel.updateOne(
            { strategyId: generationBest.generatedStrategy.strategyId },
            { aiSelfReview: aiReview },
          );
          await this.strategyLibraryModel.updateOne(
            { strategyId: generationBest.generatedStrategy.strategyId },
            { suggestedImprovements: aiReview?.suggestedParameterImprovements || [] },
          );
        }
      }

      await this.activateBestStrategy(dto.stock, generated.map((item) => item.libraryItem));
      await this.jobModel.updateOne(
        { jobId },
        {
          status: 'COMPLETED',
          completedAt: new Date(),
          candleCount: candles.length,
          generatedStrategyCount: generated.length,
        },
      );

      return this.getJob(jobId);
    } catch (error: any) {
      this.logger.error(`Strategy research failed for ${dto.stock}`, error?.message || error);
      await this.jobModel.updateOne(
        { jobId: job.jobId },
        { status: 'FAILED', completedAt: new Date(), error: error?.message || 'Unknown error' },
      );
      throw error;
    }
  }

  async getJob(jobId: string): Promise<any> {
    const job = await this.jobModel.findOne({ jobId }).lean().exec();
    const strategies = await this.generatedStrategyModel.find({ jobId }).lean().exec();
    const backtests = await this.backtestResultModel.find({ jobId }).sort({ overallScore: -1 }).lean().exec();
    return { job, strategies, backtests };
  }

  async getHistory(stock?: string): Promise<any[]> {
    const query = stock ? { stock } : {};
    return this.jobModel.find(query).sort({ createdAt: -1 }).limit(100).lean().exec();
  }

  async getLibrary(stock?: string, status?: string): Promise<any[]> {
    const query: any = {};
    if (stock) query.stock = stock;
    if (status) query.status = status;
    return this.strategyLibraryModel.find(query).sort({ overallScore: -1, generatedDate: -1 }).limit(200).lean().exec();
  }

  async getActiveStrategy(stock: string): Promise<any> {
    return this.strategyLibraryModel.findOne({ stock, status: 'ACTIVE' }).sort({ overallScore: -1 }).lean().exec();
  }

  async getBacktestReport(strategyId: string): Promise<any> {
    return this.backtestResultModel.findOne({ strategyId }).lean().exec();
  }

  async getEvolution(stock: string): Promise<any[]> {
    return this.strategyLibraryModel
      .find({ stock })
      .sort({ generatedDate: 1 })
      .select('stock timeframe historicalPeriodDays generatedDate completeStrategy.strategyName overallScore grade status backtestResult.metrics.winRate')
      .lean()
      .exec();
  }

  async updateLibraryStatus(libraryId: string, status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'): Promise<any> {
    const strategy = await this.strategyLibraryModel.findOne({ libraryId }).exec();
    if (!strategy) {
      return null;
    }

    if (status === 'ACTIVE') {
      await this.strategyLibraryModel.updateMany(
        { stock: strategy.stock, libraryId: { $ne: libraryId }, status: 'ACTIVE' },
        { status: 'INACTIVE' },
      );
    }

    strategy.status = status;
    await strategy.save();
    return strategy.toObject();
  }

  private enrichCandles(symbol: string, candles: CandleDto[]): EnrichedCandle[] {
    return candles.map((candle, index) => {
      const history = candles.slice(0, index + 1);
      return {
        ...candle,
        indicators: this.indicatorService.calculateIndicatorSnapshot(symbol, history) || {},
        patterns: this.detectCandlestickPatterns(candles, index),
        swingHigh: this.isSwingHigh(candles, index),
        swingLow: this.isSwingLow(candles, index),
      };
    });
  }

  private getMinimumRequiredCandles(timeframe: string): number {
    return timeframe.toLowerCase().includes('day') ? 20 : 50;
  }

  private buildMarketFeatures(symbol: string, candles: EnrichedCandle[]): any {
    const closes = candles.map((candle) => candle.close);
    const latest = candles[candles.length - 1];
    const recent = candles.slice(-60);
    const patternCounts = recent.flatMap((candle) => candle.patterns).reduce((counts, pattern) => {
      counts[pattern] = (counts[pattern] || 0) + 1;
      return counts;
    }, {} as Record<string, number>);
    const support = Math.min(...recent.map((candle) => candle.low));
    const resistance = Math.max(...recent.map((candle) => candle.high));
    const averageCandleSize = this.indicatorService.calculateAverageCandleSize(recent, recent.length);
    const averageVolume = this.indicatorService.calculateAverageVolume(recent, recent.length);
    const volatility = latest.indicators?.atr14 && latest.close ? (latest.indicators.atr14 / latest.close) * 100 : 0;

    return {
      symbol,
      candleCount: candles.length,
      latestClose: latest.close,
      ema20: latest.indicators?.ema20 || 0,
      ema50: latest.indicators?.ema50 || 0,
      rsi14: latest.indicators?.rsi14 || 50,
      macd: latest.indicators?.macd || 0,
      macdSignal: latest.indicators?.macdSignal || 0,
      macdHistogram: latest.indicators?.macdHistogram || 0,
      adx14: latest.indicators?.adx14 || 0,
      atr14: latest.indicators?.atr14 || 0,
      vwap: latest.indicators?.vwap || 0,
      volume: latest.volume,
      averageVolume,
      averageCandleSize,
      volatility,
      trend: this.describeTrend(latest),
      support,
      resistance,
      detectedCandlePatterns: patternCounts,
      swingHighCount: recent.filter((candle) => candle.swingHigh).length,
      swingLowCount: recent.filter((candle) => candle.swingLow).length,
      marketStructure: this.describeMarketStructure(closes),
    };
  }

  private async generateStrategyGeneration(
    dto: CreateStrategyResearchDto,
    marketFeatures: any,
    context: {
      generation: number;
      bestStrategy?: any;
      bestBacktestSummary?: any;
      aiReview?: any;
      reviewCallsRemaining: number;
    },
  ): Promise<any> {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('AI Strategy Research requires OPENAI_API_KEY because predefined strategy templates are disabled.');
    }

    const prompt = JSON.stringify({
      task: context.generation === 1
        ? 'Act as a quantitative research analyst. Discover original candidate trading rule combinations for this stock only. Do not choose from predefined strategy templates.'
        : 'Improve the best previous strategy using only the supplied backtest summary and AI review. Do not use raw candles. Create evolved candidate variations that address the failure points.',
      stock: dto.stock,
      timeframe: dto.timeframe,
      historicalPeriodDays: dto.historicalPeriodDays,
      marketFeatures,
      generation: context.generation,
      maxIterations: MAX_RESEARCH_ITERATIONS,
      winningCriteria: {
        winRate: '>= 70',
        profitFactor: '>= 1.8',
        maximumDrawdownPercent: '<= 10',
        completedTrades: '>= 50',
        netProfit: '> 0',
      },
      previousBestStrategy: context.bestStrategy || null,
      previousBestBacktestSummary: context.bestBacktestSummary || null,
      previousAIReview: context.aiReview || null,
      reviewCallsRemaining: context.reviewCallsRemaining,
      constraints: [
        'Do not send or request raw candle arrays.',
        'Do not simply optimize EMA, RSI, or MACD parameters.',
        'Use any original combination of indicators, candlestick patterns, market structure, volume, support, resistance, trend, volatility, ATR, VWAP, swings, and risk logic.',
        'Candidate count is not fixed. Return only candidates that are materially different and testable.',
        'Each candidate must include executable parameters for the existing backtest engine, but the named rules and reasoning must describe the full invented strategy logic.',
      ],
      outputSchema: {
        improvementReason: 'string explaining what changed from the parent strategy, empty for generation 1',
        strategies: [
          {
            strategyName: 'string',
            type: 'original descriptive research category, not a template name',
            entryRules: ['string'],
            exitRules: ['string'],
            stopLossLogic: 'string',
            targetLogic: 'string',
            riskReward: 'string',
            maximumHoldingTime: 'number of candles',
            applicableMarketCondition: 'string',
            confidence: '0-100',
            reasoning: 'string',
            strengths: ['string'],
            weaknesses: ['string'],
            parameters: {
              direction: 'LONG or SHORT',
              entryMode: 'TREND, MOMENTUM, BREAKOUT, MEAN_REVERSION, PULLBACK, or RANGE',
              rsiMin: 'optional number',
              rsiMax: 'optional number',
              adxMin: 'optional number',
              volumeMultiplier: 'optional number',
              stopLossAtrMultiplier: 'number',
              targetAtrMultiplier: 'number',
              maxHoldingCandles: 'number',
            },
          },
        ],
      },
    });

    const response = await this.openai.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'system',
          content: 'You are an AI quant research analyst doing iterative strategy discovery for one stock. You are not selecting templates. Invent rule combinations from structured market features and previous backtest summaries. Return JSON only.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.35,
      max_tokens: 1800,
    });

    return JSON.parse(response.choices[0]?.message?.content || '{"strategies":[]}');
  }

  private normalizeStrategies(
    aiResponse: any,
    generation: number,
    parentStrategyId?: string,
    improvementReason?: string,
  ): ResearchStrategy[] {
    const strategies = Array.isArray(aiResponse?.strategies) ? aiResponse.strategies : [];
    const normalized = strategies.map((strategy: any, index: number) => ({
      strategyName: String(strategy.strategyName || strategy.name || `Research Strategy ${index + 1}`),
      type: String(strategy.type || 'AI Discovered'),
      entryRules: this.toStringArray(strategy.entryRules),
      exitRules: this.toStringArray(strategy.exitRules),
      stopLossLogic: String(strategy.stopLossLogic || 'Stop at 1.2 ATR from entry'),
      targetLogic: String(strategy.targetLogic || 'Target at 2 ATR from entry'),
      riskReward: String(strategy.riskReward || '1:2'),
      maximumHoldingTime: Number(strategy.maximumHoldingTime || strategy.parameters?.maxHoldingCandles || 12),
      applicableMarketCondition: String(strategy.applicableMarketCondition || 'TRENDING'),
      confidence: this.clamp(Number(strategy.confidence || 60), 0, 100),
      reasoning: String(strategy.reasoning || 'Generated from structured market features.'),
      strengths: this.toStringArray(strategy.strengths),
      weaknesses: this.toStringArray(strategy.weaknesses),
      parentStrategyId,
      generation,
      improvementReason: String(strategy.improvementReason || improvementReason || aiResponse?.improvementReason || ''),
      parameters: {
        direction: ['LONG', 'SHORT'].includes(strategy.parameters?.direction) ? strategy.parameters.direction : 'LONG',
        entryMode: ['TREND', 'MOMENTUM', 'BREAKOUT', 'MEAN_REVERSION', 'PULLBACK', 'RANGE'].includes(strategy.parameters?.entryMode)
          ? strategy.parameters.entryMode
          : 'MOMENTUM',
        rsiMin: strategy.parameters?.rsiMin,
        rsiMax: strategy.parameters?.rsiMax,
        adxMin: strategy.parameters?.adxMin,
        volumeMultiplier: strategy.parameters?.volumeMultiplier,
        stopLossAtrMultiplier: Number(strategy.parameters?.stopLossAtrMultiplier || 1.2),
        targetAtrMultiplier: Number(strategy.parameters?.targetAtrMultiplier || 2),
        maxHoldingCandles: Number(strategy.parameters?.maxHoldingCandles || strategy.maximumHoldingTime || 12),
      },
    }));

    if (normalized.length === 0) {
      throw new Error('AI did not return any testable strategy candidates.');
    }

    return normalized;
  }

  private backtestStrategy(strategy: ResearchStrategy, candles: EnrichedCandle[]): any {
    const trades = [];
    const equityCurve = [{ timestamp: candles[0].timestamp, equity: INITIAL_CAPITAL }];
    let equity = INITIAL_CAPITAL;
    let peakEquity = INITIAL_CAPITAL;
    let maxDrawdown = 0;
    let activeTrade: any = null;

    for (let index = 30; index < candles.length; index++) {
      const candle = candles[index];
      if (activeTrade) {
        const close = this.evaluateActiveTrade(activeTrade, candle, index);
        if (close) {
          trades.push(close);
          equity += close.profitLoss;
          peakEquity = Math.max(peakEquity, equity);
          maxDrawdown = Math.max(maxDrawdown, peakEquity - equity);
          equityCurve.push({ timestamp: candle.timestamp, equity: Number(equity.toFixed(2)) });
          activeTrade = null;
        }
        continue;
      }

      if (this.hasEntrySignal(strategy, candles, index)) {
        const atr = candle.indicators?.atr14 || Math.max(candle.high - candle.low, candle.close * 0.005);
        const isLong = strategy.parameters.direction === 'LONG';
        const quantity = POSITION_SIZE / candle.close;
        activeTrade = {
          entryIndex: index,
          entryTime: candle.timestamp,
          entryPrice: candle.close,
          direction: strategy.parameters.direction,
          quantity,
          stopLoss: isLong
            ? candle.close - atr * strategy.parameters.stopLossAtrMultiplier
            : candle.close + atr * strategy.parameters.stopLossAtrMultiplier,
          target: isLong
            ? candle.close + atr * strategy.parameters.targetAtrMultiplier
            : candle.close - atr * strategy.parameters.targetAtrMultiplier,
          maxExitIndex: index + strategy.parameters.maxHoldingCandles,
        };
      }
    }

    const metrics = this.calculateBacktestMetrics(trades, maxDrawdown);
    const monthlyProfit = this.calculateMonthlyProfit(trades);
    const overallScore = this.scoreBacktest(metrics, strategy.confidence);
    const grade = this.gradeScore(overallScore);
    return { trades, metrics, monthlyProfit, equityCurve, overallScore, grade };
  }

  private hasEntrySignal(strategy: ResearchStrategy, candles: EnrichedCandle[], index: number): boolean {
    const candle = candles[index];
    const previous = candles[index - 1];
    const indicators = candle.indicators || {};
    const params = strategy.parameters;
    if (params.rsiMin && Number(indicators.rsi14 || 50) < params.rsiMin) return false;
    if (params.rsiMax && Number(indicators.rsi14 || 50) > params.rsiMax) return false;
    if (params.adxMin && Number(indicators.adx14 || 0) < params.adxMin) return false;
    if (params.volumeMultiplier) {
      const averageVolume = this.indicatorService.calculateAverageVolume(candles.slice(Math.max(0, index - 20), index), 20);
      if (averageVolume > 0 && candle.volume < averageVolume * params.volumeMultiplier) return false;
    }

    const longTrend = candle.close > indicators.ema20 && indicators.ema20 >= indicators.ema50;
    const shortTrend = candle.close < indicators.ema20 && indicators.ema20 <= indicators.ema50;
    const breakout = candle.close > Math.max(...candles.slice(index - 20, index).map((item) => item.high));
    const breakdown = candle.close < Math.min(...candles.slice(index - 20, index).map((item) => item.low));
    const pullback = params.direction === 'LONG' ? previous.close < previous.indicators?.ema20 && candle.close > indicators.ema20 : previous.close > previous.indicators?.ema20 && candle.close < indicators.ema20;
    const rangeLong = candle.swingLow || candle.patterns.some((pattern) => ['Hammer', 'Dragonfly Doji', 'Bullish Engulfing'].includes(pattern));
    const rangeShort = candle.swingHigh || candle.patterns.some((pattern) => ['Gravestone Doji', 'Bearish Engulfing', 'Dark Cloud Cover'].includes(pattern));

    switch (params.entryMode) {
      case 'TREND': return params.direction === 'LONG' ? longTrend : shortTrend;
      case 'MOMENTUM': return params.direction === 'LONG' ? indicators.macdHistogram > 0 && candle.close > previous.close : indicators.macdHistogram < 0 && candle.close < previous.close;
      case 'BREAKOUT': return params.direction === 'LONG' ? breakout : breakdown;
      case 'MEAN_REVERSION': return params.direction === 'LONG' ? Number(indicators.rsi14 || 50) <= 35 : Number(indicators.rsi14 || 50) >= 65;
      case 'PULLBACK': return pullback;
      case 'RANGE': return params.direction === 'LONG' ? rangeLong : rangeShort;
      default: return false;
    }
  }

  private evaluateActiveTrade(trade: any, candle: EnrichedCandle, index: number): any | null {
    const isLong = trade.direction === 'LONG';
    const stopHit = isLong ? candle.low <= trade.stopLoss : candle.high >= trade.stopLoss;
    const targetHit = isLong ? candle.high >= trade.target : candle.low <= trade.target;
    const timeExit = index >= trade.maxExitIndex;
    if (!stopHit && !targetHit && !timeExit) return null;

    const exitPrice = stopHit ? trade.stopLoss : targetHit ? trade.target : candle.close;
    const profitLoss = isLong
      ? (exitPrice - trade.entryPrice) * trade.quantity
      : (trade.entryPrice - exitPrice) * trade.quantity;
    return {
      entryTime: trade.entryTime,
      exitTime: candle.timestamp,
      direction: trade.direction,
      entryPrice: Number(trade.entryPrice.toFixed(2)),
      exitPrice: Number(exitPrice.toFixed(2)),
      quantity: Number(trade.quantity.toFixed(4)),
      profitLoss: Number(profitLoss.toFixed(2)),
      holdingCandles: index - trade.entryIndex,
      closeReason: stopHit ? 'STOP_LOSS' : targetHit ? 'TARGET' : 'MAX_HOLDING_TIME',
    };
  }

  private calculateBacktestMetrics(trades: any[], maxDrawdown: number): any {
    const winningTrades = trades.filter((trade) => trade.profitLoss > 0);
    const losingTrades = trades.filter((trade) => trade.profitLoss < 0);
    const netProfit = winningTrades.reduce((sum, trade) => sum + trade.profitLoss, 0);
    const netLoss = Math.abs(losingTrades.reduce((sum, trade) => sum + trade.profitLoss, 0));
    const averageProfit = winningTrades.length ? netProfit / winningTrades.length : 0;
    const averageLoss = losingTrades.length ? netLoss / losingTrades.length : 0;
    return {
      totalTrades: trades.length,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate: trades.length ? Number(((winningTrades.length / trades.length) * 100).toFixed(2)) : 0,
      netProfit: Number(netProfit.toFixed(2)),
      netLoss: Number(netLoss.toFixed(2)),
      profitFactor: netLoss > 0 ? Number((netProfit / netLoss).toFixed(2)) : null,
      averageProfit: Number(averageProfit.toFixed(2)),
      averageLoss: Number(averageLoss.toFixed(2)),
      maximumDrawdown: Number(maxDrawdown.toFixed(2)),
      averageHoldingTime: trades.length ? Number((trades.reduce((sum, trade) => sum + trade.holdingCandles, 0) / trades.length).toFixed(2)) : 0,
      largestWin: winningTrades.length ? Math.max(...winningTrades.map((trade) => trade.profitLoss)) : 0,
      largestLoss: losingTrades.length ? Math.min(...losingTrades.map((trade) => trade.profitLoss)) : 0,
    };
  }

  private calculateMonthlyProfit(trades: any[]): any[] {
    const monthly = trades.reduce((result, trade) => {
      const month = new Date(trade.exitTime).toISOString().slice(0, 7);
      result[month] = (result[month] || 0) + trade.profitLoss;
      return result;
    }, {} as Record<string, number>);
    return Object.entries(monthly).map(([month, profit]) => ({ month, profit: Number(Number(profit).toFixed(2)) }));
  }

  private summarizeBacktestResult(backtestResult: any): any {
    const metrics = backtestResult?.metrics || {};
    return {
      strategyId: backtestResult?.strategyId,
      overallScore: backtestResult?.overallScore || 0,
      grade: backtestResult?.grade || 'D',
      totalTrades: metrics.totalTrades || 0,
      winningTrades: metrics.winningTrades || 0,
      losingTrades: metrics.losingTrades || 0,
      winRate: metrics.winRate || 0,
      netProfit: metrics.netProfit || 0,
      netLoss: metrics.netLoss || 0,
      profitFactor: metrics.profitFactor,
      maximumDrawdown: metrics.maximumDrawdown || 0,
      maximumDrawdownPercent: Number((((metrics.maximumDrawdown || 0) / INITIAL_CAPITAL) * 100).toFixed(2)),
      averageHoldingTime: metrics.averageHoldingTime || 0,
      largestWin: metrics.largestWin || 0,
      largestLoss: metrics.largestLoss || 0,
    };
  }

  private isWinningBacktest(metrics: any): boolean {
    const maximumDrawdownPercent = ((metrics.maximumDrawdown || 0) / INITIAL_CAPITAL) * 100;
    return Number(metrics.winRate || 0) >= 70
      && Number(metrics.profitFactor || 0) >= 1.8
      && maximumDrawdownPercent <= 10
      && Number(metrics.totalTrades || 0) >= 50
      && Number(metrics.netProfit || 0) > Number(metrics.netLoss || 0);
  }

  private scoreBacktest(metrics: any, confidence: number): number {
    if (metrics.totalTrades === 0) {
      return 0;
    }

    const minimumReliableTrades = 10;
    const sampleReliability = Math.min(1, metrics.totalTrades / minimumReliableTrades);
    const tradeScore = Math.min(metrics.totalTrades, 30) * 1.5;
    const winRateScore = metrics.winRate * 0.25;
    const profitFactorScore = Math.min(metrics.profitFactor || 0, 3) * 10;
    const pnlScore = Math.max(-20, Math.min(25, (metrics.netProfit - metrics.netLoss) / 100));
    const drawdownPenalty = Math.min(20, metrics.maximumDrawdown / 250);
    const rawScore = tradeScore + winRateScore + profitFactorScore + pnlScore + confidence * 0.15 - drawdownPenalty;
    return Math.round(this.clamp(rawScore * sampleReliability, 0, 100));
  }

  private gradeScore(score: number): string {
    if (score >= 90) return 'A+';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B+';
    if (score >= 60) return 'B';
    if (score >= 50) return 'C';
    return 'D';
  }

  private async reviewStrategy(stock: string, strategy: ResearchStrategy, backtest: any, marketFeatures: any): Promise<any> {
    const fallback = {
      whyStrategySucceeded: backtest.metrics.netProfit > backtest.metrics.netLoss ? 'Profitable trades outweighed losses in replay.' : 'Limited success in this historical replay.',
      whyStrategyFailed: backtest.metrics.netProfit <= backtest.metrics.netLoss ? 'Losses, weak entry frequency, or drawdown reduced the score.' : 'Main failure risk is condition-specific degradation.',
      weakestConditions: ['Low volume', 'Choppy candles', 'Weak trend confirmation'],
      strongestConditions: [strategy.applicableMarketCondition],
      howStrategyCanBeImproved: ['Tune ATR multipliers', 'Filter lower-quality signals'],
      suggestedParameterImprovements: ['Re-test RSI and ADX thresholds', 'Compare holding time variants'],
    };

    if (!process.env.OPENAI_API_KEY) {
      return fallback;
    }

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: 'Review this backtested trading strategy. Return JSON only with the requested fields.' },
          { role: 'user', content: JSON.stringify({ stock, strategy, backtest: backtest.metrics, marketFeatures }) },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
        max_tokens: 900,
      });
      return JSON.parse(response.choices[0]?.message?.content || JSON.stringify(fallback));
    } catch (error: any) {
      this.logger.warn(`AI self review fallback used for ${stock}: ${error?.message || error}`);
      return fallback;
    }
  }

  private async activateBestStrategy(stock: string, libraryItems: any[]): Promise<void> {
    const bestNew = libraryItems.sort((a, b) => b.overallScore - a.overallScore)[0];
    if (!bestNew) return;

    const active = await this.strategyLibraryModel.findOne({ stock, status: 'ACTIVE' }).sort({ overallScore: -1 }).exec();
    if (!active || bestNew.overallScore > active.overallScore) {
      await this.strategyLibraryModel.updateMany({ stock, status: 'ACTIVE' }, { status: 'INACTIVE' });
      await this.strategyLibraryModel.updateOne({ libraryId: bestNew.libraryId }, { status: 'ACTIVE' });
    }
  }

  private detectCandlestickPatterns(candles: CandleDto[], index: number): string[] {
    const candle = candles[index];
    const previous = candles[index - 1];
    const twoBack = candles[index - 2];
    const patterns: string[] = [];
    const range = Math.max(candle.high - candle.low, 0.0001);
    const body = Math.abs(candle.close - candle.open);
    const upperWick = candle.high - Math.max(candle.open, candle.close);
    const lowerWick = Math.min(candle.open, candle.close) - candle.low;
    const bodyRatio = body / range;

    if (bodyRatio <= 0.1) patterns.push('Doji');
    if (bodyRatio <= 0.08 && lowerWick > range * 0.6) patterns.push('Dragonfly Doji');
    if (bodyRatio <= 0.08 && upperWick > range * 0.6) patterns.push('Gravestone Doji');
    if (bodyRatio <= 0.35 && lowerWick >= body * 2 && upperWick <= body) patterns.push('Hammer');
    if (bodyRatio <= 0.35 && upperWick >= body * 2 && lowerWick <= body) patterns.push('Inverted Hammer');
    if (bodyRatio >= 0.9) patterns.push('Marubozu');
    if (bodyRatio > 0.1 && bodyRatio <= 0.35 && upperWick > body && lowerWick > body) patterns.push('Spinning Top');

    if (previous) {
      const bullishEngulfing = previous.close < previous.open && candle.close > candle.open && candle.open <= previous.close && candle.close >= previous.open;
      const bearishEngulfing = previous.close > previous.open && candle.close < candle.open && candle.open >= previous.close && candle.close <= previous.open;
      if (bullishEngulfing) patterns.push('Bullish Engulfing');
      if (bearishEngulfing) patterns.push('Bearish Engulfing');
      if (candle.high < previous.high && candle.low > previous.low) patterns.push('Inside Bar');
      if (candle.high > previous.high && candle.low < previous.low) patterns.push('Outside Bar');
      if (previous.close < previous.open && candle.open < previous.low && candle.close > (previous.open + previous.close) / 2) patterns.push('Piercing Pattern');
      if (previous.close > previous.open && candle.open > previous.high && candle.close < (previous.open + previous.close) / 2) patterns.push('Dark Cloud Cover');
      if (candle.high < previous.high && candle.low > previous.low && bodyRatio < 0.5) patterns.push('Harami');
    }

    if (previous && twoBack) {
      if (twoBack.close < twoBack.open && bodyRatio <= 0.35 && candle.close > candle.open && candle.close > (twoBack.open + twoBack.close) / 2) patterns.push('Morning Star');
      if (twoBack.close > twoBack.open && bodyRatio <= 0.35 && candle.close < candle.open && candle.close < (twoBack.open + twoBack.close) / 2) patterns.push('Evening Star');
    }

    return patterns;
  }

  private isSwingHigh(candles: CandleDto[], index: number): boolean {
    if (index < 2 || index > candles.length - 3) return false;
    const current = candles[index].high;
    return current > candles[index - 1].high && current > candles[index - 2].high && current > candles[index + 1].high && current > candles[index + 2].high;
  }

  private isSwingLow(candles: CandleDto[], index: number): boolean {
    if (index < 2 || index > candles.length - 3) return false;
    const current = candles[index].low;
    return current < candles[index - 1].low && current < candles[index - 2].low && current < candles[index + 1].low && current < candles[index + 2].low;
  }

  private describeTrend(candle: EnrichedCandle): string {
    const indicators = candle.indicators || {};
    if (candle.close > indicators.ema20 && indicators.ema20 > indicators.ema50) return 'BULLISH';
    if (candle.close < indicators.ema20 && indicators.ema20 < indicators.ema50) return 'BEARISH';
    return 'SIDEWAYS';
  }

  private describeMarketStructure(closes: number[]): string {
    const recent = closes.slice(-20);
    const first = recent[0] || 0;
    const last = recent[recent.length - 1] || 0;
    const changePercent = first ? ((last - first) / first) * 100 : 0;
    if (changePercent > 2) return 'Higher highs / upward structure';
    if (changePercent < -2) return 'Lower lows / downward structure';
    return 'Range-bound structure';
  }

  private toStringArray(value: any): string[] {
    return Array.isArray(value) ? value.map((item) => String(item)) : [];
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }
}