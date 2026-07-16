import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import OpenAI from 'openai';
import { AIAnalysis, AIAnalysisDocument } from './schemas/ai-analysis.schema';

interface AIAnalysisHistoryFilters {
  symbol?: string;
  dateFrom?: string;
  dateTo?: string;
  decision?: 'YES' | 'NO';
  page?: number;
  pageSize?: number;
}

interface AIResponse {
  decision: 'YES' | 'NO';
  confidence: number;
  expectedMovePercent: number;
  trendStrength: number;
  whipsawProbability: number;
  marketCondition: 'TRENDING' | 'RANGING' | 'VOLATILE' | 'UNCLEAR';
  stopLossMultiplier: number;
  targetMultiplier: number;
  reason: string;
}

interface MarketSummaryForAI {
  price: number;
  ema20: number;
  ema50: number;
  rsi14: number;
  atr14: number;
  macd: number;
  adx14: number;
  vwap: number;
  averageVolume: number;
  averageCandleSize: number;
  upperWickPercent: number;
  lowerWickPercent: number;
}

export interface DirectionalAIResponse {
  decision: 'BUY' | 'SELL' | 'WAIT';
  confidence: number;
  riskProfile: 'LOW' | 'MEDIUM' | 'HIGH';
  stopLossMultiplier: number;
  targetMultiplier: number;
  reason: string;
}

export interface DirectionalTradeManagementResponse {
  decision: 'CONTINUE' | 'EXIT';
  targetMultiplier: number;
  reason: string;
}

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_OPENAI_MAX_RETRIES = 2;
const DEFAULT_OPENAI_TIMEOUT_MS = 20000;
const OPENAI_MAX_COMPLETION_TOKENS = 320;

@Injectable()
export class AIAnalysisService {
  private logger = new Logger('AIAnalysisService');
  private openai: OpenAI;
  private analysisInterval: number;
  private lastAnalysisTimeBySymbol = new Map<string, number>();
  private readonly model: string;
  private readonly maxRetries: number;

  constructor(
    @InjectModel(AIAnalysis.name)
    private aiAnalysisModel: Model<AIAnalysisDocument>,
  ) {
    this.model = process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;
    this.maxRetries = parseInt(process.env.OPENAI_MAX_RETRIES || `${DEFAULT_OPENAI_MAX_RETRIES}`);
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      maxRetries: 0,
      timeout: parseInt(process.env.OPENAI_TIMEOUT_MS || `${DEFAULT_OPENAI_TIMEOUT_MS}`),
    });
    this.analysisInterval = parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15') * 60 * 1000;
  }

  async analyzeMarketConditions(
    symbol: string,
    marketSummary: any,
  ): Promise<AIResponse> {
    const now = Date.now();
    const lastAnalysisTime = this.lastAnalysisTimeBySymbol.get(symbol) || 0;
    
    // Check if enough time has passed since last analysis
    if (now - lastAnalysisTime < this.analysisInterval) {
      this.logger.debug(`Analysis interval not reached yet for ${symbol}`);
      return {
        decision: 'NO',
        confidence: 0,
        expectedMovePercent: 0,
        trendStrength: 0,
        whipsawProbability: 0,
        marketCondition: 'UNCLEAR',
        stopLossMultiplier: 1,
        targetMultiplier: 2,
        reason: 'Waiting for next analysis interval',
      };
    }

    try {
      this.assertConfigured();
      const normalizedMarketSummary = this.normalizeMarketSummary(marketSummary);
      const prompt = this.buildPrompt(symbol, normalizedMarketSummary);
      
      this.logger.debug(`Sending analysis request to OpenAI for ${symbol} using ${this.model}`);

      const content = await this.requestAnalysisWithRetry(prompt);

      const aiResponse = this.parseAIResponse(content);
      
      this.logger.debug(`AI Decision: ${aiResponse.decision}, Confidence: ${aiResponse.confidence}`);

      // Store analysis in database
      await this.aiAnalysisModel.create({
        symbol,
        timestamp: new Date(),
        decision: aiResponse.decision,
        confidence: aiResponse.confidence,
        expectedMovePercent: aiResponse.expectedMovePercent,
        trendStrength: aiResponse.trendStrength,
        whipsawProbability: aiResponse.whipsawProbability,
        marketCondition: aiResponse.marketCondition,
        stopLossMultiplier: aiResponse.stopLossMultiplier,
        targetMultiplier: aiResponse.targetMultiplier,
        reason: aiResponse.reason,
        marketSummary: normalizedMarketSummary,
        marketSnapshot: normalizedMarketSummary,
        openAIResponse: content,
      });

      this.lastAnalysisTimeBySymbol.set(symbol, Date.now());

      return aiResponse;
    } catch (error: any) {
      this.logger.error('Failed to analyze market conditions', this.formatOpenAIError(error));
      throw error;
    }
  }

  async analyzeDirectionalMarket(symbol: string, marketSummary: any): Promise<DirectionalAIResponse> {
    this.assertConfigured();
    const normalizedMarketSummary = this.normalizeMarketSummary(marketSummary);
    const prompt = JSON.stringify({
      task: 'Decide one directional paper trade action for this symbol.',
      allowedDecisions: ['BUY', 'SELL', 'WAIT'],
      symbol,
      marketSummary: normalizedMarketSummary,
      rules: [
        'BUY means open only one BUY trade.',
        'SELL means open only one SELL trade.',
        'WAIT means do not trade.',
        'Use atr14 to recommend stopLossMultiplier and targetMultiplier.',
      ],
      output: {
        decision: 'BUY, SELL, or WAIT',
        confidence: 'integer 0-100',
        riskProfile: 'LOW, MEDIUM, or HIGH',
        stopLossMultiplier: 'number from 0.5 to 2.5',
        targetMultiplier: 'number from 1.0 to 5.0',
        reason: 'one concise sentence, max 220 characters',
      },
    });
    const content = await this.requestDirectionalJson(prompt, 'Return JSON only with exactly: decision, confidence, riskProfile, stopLossMultiplier, targetMultiplier, reason.');
    return this.parseDirectionalAIResponse(content);
  }

  async manageDirectionalTrade(symbol: string, marketSummary: any, trade: any): Promise<DirectionalTradeManagementResponse> {
    this.assertConfigured();
    const normalizedMarketSummary = this.normalizeMarketSummary(marketSummary);
    const prompt = JSON.stringify({
      task: 'Manage an already open directional paper trade near target.',
      allowedDecisions: ['CONTINUE', 'EXIT'],
      symbol,
      trade,
      marketSummary: normalizedMarketSummary,
      rules: [
        'EXIT means close immediately.',
        'CONTINUE means trail stop only toward profit and extend target.',
        'Never increase risk.',
      ],
      output: {
        decision: 'CONTINUE or EXIT',
        targetMultiplier: 'number from 1.0 to 5.0 for target extension',
        reason: 'one concise sentence, max 220 characters',
      },
    });
    const content = await this.requestDirectionalJson(prompt, 'Return JSON only with exactly: decision, targetMultiplier, reason.');
    return this.parseDirectionalTradeManagementResponse(content);
  }

  private buildPrompt(symbol: string, marketSummary: MarketSummaryForAI): string {
    return JSON.stringify({
      task: 'Evaluate only whether the opposite BUY+SELL paper strategy should execute now.',
      symbol,
      strategy: {
        buy: 'entry at current price, stop loss is ATR multiplied by stopLossMultiplier below entry, target is ATR multiplied by targetMultiplier above entry',
        sell: 'entry at current price, stop loss is ATR multiplied by stopLossMultiplier above entry, target is ATR multiplied by targetMultiplier below entry',
        structure: 'BUY and SELL are opened together at the same current price',
        successCriterion: 'YES only if one side has a strong probability of reaching its ATR-based target before the opposite side hits its ATR-based stop loss, and before whipsaw can stop both sides',
        atrUsage: 'Use marketSummary.atr14 as the current Average True Range. Recommend stopLossMultiplier and targetMultiplier based on volatility, trend strength, market condition, and momentum.',
      },
      requiredAssessment: [
        'current market trend',
        'trend strength',
        'expected directional move percent',
        'whipsaw probability',
        'volatility suitability',
        'risk that both BUY and SELL hit stop loss',
        'probability that one side reaches target before the opposite side hits stop loss',
        'current market suitability for this exact strategy',
      ],
      marketSummary,
      output: {
        decision: 'YES or NO',
        confidence: 'integer 0-100',
        expectedMovePercent: 'number, estimated absolute directional move percent from current price',
        trendStrength: 'integer 0-100',
        whipsawProbability: 'integer 0-100',
        marketCondition: 'TRENDING, RANGING, VOLATILE, or UNCLEAR',
        stopLossMultiplier: 'number from 0.5 to 2.5; smaller in tight/clean trends, larger in volatile/whipsaw conditions',
        targetMultiplier: 'number from 1.0 to 5.0; larger for strong trends and momentum, smaller for unclear or ranging conditions',
        reason: 'one concise sentence explaining suitability for this exact strategy, max 220 characters',
      },
    });
  }

  private async requestAnalysisWithRetry(prompt: string): Promise<string> {
    let lastError: any;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.openai.chat.completions.create({
          model: this.model,
          messages: [
            {
              role: 'system',
              content:
                'You are a professional quantitative market analyst evaluating opportunities for the specified simultaneous BUY+SELL strategy. Judge relative opportunity, not absolute safety: compare trend quality, expected directional move, volatility, momentum, and whipsaw risk against an average market setup. Choose YES when the setup is above average for one side reaching its ATR-based target before the opposite ATR-based stop, even if risk remains; choose NO when the setup is below average or whipsaw risk dominates. Produce varied decisions based on the supplied market conditions. Return structured JSON only with exactly these keys: decision, confidence, expectedMovePercent, trendStrength, whipsawProbability, marketCondition, stopLossMultiplier, targetMultiplier, reason. Do not add fields. In reason, briefly state why the opportunity is above or below average for this exact strategy.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.1,
          max_tokens: OPENAI_MAX_COMPLETION_TOKENS,
        });

        const content = response.choices[0]?.message?.content;
        if (!content) {
          throw new Error('Empty response from OpenAI');
        }

        return content;
      } catch (error: any) {
        lastError = error;
        if (!this.isRetryableOpenAIError(error) || attempt === this.maxRetries) {
          break;
        }

        await this.delay(500 * 2 ** attempt);
      }
    }

    throw lastError;
  }

  private async requestDirectionalJson(prompt: string, systemContent: string): Promise<string> {
    const response = await this.openai.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: systemContent },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
      max_tokens: OPENAI_MAX_COMPLETION_TOKENS,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    return content;
  }

  private parseDirectionalAIResponse(content: string): DirectionalAIResponse {
    const parsed = JSON.parse(content);
    if (!['BUY', 'SELL', 'WAIT'].includes(parsed.decision)) {
      throw new Error('Invalid directional decision');
    }
    if (!['LOW', 'MEDIUM', 'HIGH'].includes(parsed.riskProfile)) {
      throw new Error('Invalid riskProfile');
    }
    return {
      decision: parsed.decision,
      confidence: this.parseScore(parsed.confidence, 'confidence'),
      riskProfile: parsed.riskProfile,
      stopLossMultiplier: this.parseMultiplier(parsed.stopLossMultiplier, 'stopLossMultiplier', 0.5, 2.5),
      targetMultiplier: this.parseMultiplier(parsed.targetMultiplier, 'targetMultiplier', 1, 5),
      reason: this.parseReason(parsed.reason),
    };
  }

  private parseDirectionalTradeManagementResponse(content: string): DirectionalTradeManagementResponse {
    const parsed = JSON.parse(content);
    if (!['CONTINUE', 'EXIT'].includes(parsed.decision)) {
      throw new Error('Invalid trade management decision');
    }
    return {
      decision: parsed.decision,
      targetMultiplier: this.parseMultiplier(parsed.targetMultiplier ?? 1, 'targetMultiplier', 1, 5),
      reason: this.parseReason(parsed.reason),
    };
  }

  private parseAIResponse(content: string): AIResponse {
    try {
      const parsed = JSON.parse(content);

      if (!['YES', 'NO'].includes(parsed.decision)) {
        throw new Error('Invalid decision value');
      }

      const confidence = this.parseScore(parsed.confidence, 'confidence');
      const expectedMovePercent = this.parseExpectedMovePercent(parsed.expectedMovePercent);
      const trendStrength = this.parseScore(parsed.trendStrength, 'trendStrength');
      const whipsawProbability = this.parseScore(parsed.whipsawProbability, 'whipsawProbability');
      const marketCondition = this.parseMarketCondition(parsed.marketCondition);
      const stopLossMultiplier = this.parseMultiplier(parsed.stopLossMultiplier, 'stopLossMultiplier', 0.5, 2.5);
      const targetMultiplier = this.parseMultiplier(parsed.targetMultiplier, 'targetMultiplier', 1, 5);
      const reason = this.parseReason(parsed.reason);

      return {
        decision: parsed.decision,
        confidence,
        expectedMovePercent,
        trendStrength,
        whipsawProbability,
        marketCondition,
        stopLossMultiplier,
        targetMultiplier,
        reason,
      };
    } catch (error: any) {
      this.logger.error('Failed to parse AI response', error?.message || error);
      throw new Error(`Invalid AI response format: ${error.message}`);
    }
  }

  private normalizeMarketSummary(marketSummary: any): MarketSummaryForAI {
    return {
      price: this.parseFiniteNumber(marketSummary?.price, 'price'),
      ema20: this.parseFiniteNumber(marketSummary?.ema20, 'ema20'),
      ema50: this.parseFiniteNumber(marketSummary?.ema50, 'ema50'),
      rsi14: this.parseFiniteNumber(marketSummary?.rsi14, 'rsi14'),
      atr14: this.parseFiniteNumber(marketSummary?.atr14, 'atr14'),
      macd: this.parseFiniteNumber(marketSummary?.macd, 'macd'),
      adx14: this.parseFiniteNumber(marketSummary?.adx14, 'adx14'),
      vwap: this.parseFiniteNumber(marketSummary?.vwap, 'vwap'),
      averageVolume: this.parseFiniteNumber(marketSummary?.averageVolume, 'averageVolume'),
      averageCandleSize: this.parseFiniteNumber(marketSummary?.averageCandleSize, 'averageCandleSize'),
      upperWickPercent: this.parseFiniteNumber(marketSummary?.upperWickPercent, 'upperWickPercent'),
      lowerWickPercent: this.parseFiniteNumber(marketSummary?.lowerWickPercent, 'lowerWickPercent'),
    };
  }

  private parseFiniteNumber(value: any, fieldName: string): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Invalid market summary field: ${fieldName}`);
    }

    return Number(parsed.toFixed(4));
  }

  private parseScore(value: any, fieldName: string): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      throw new Error(`Invalid ${fieldName}; expected number from 0 to 100`);
    }

    return Math.round(parsed);
  }

  private parseExpectedMovePercent(value: any): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      throw new Error('Invalid expectedMovePercent; expected number from 0 to 100');
    }

    return Number(parsed.toFixed(2));
  }

  private parseMarketCondition(value: any): AIResponse['marketCondition'] {
    if (!['TRENDING', 'RANGING', 'VOLATILE', 'UNCLEAR'].includes(value)) {
      throw new Error('Invalid marketCondition value');
    }

    return value;
  }

  private parseMultiplier(value: any, fieldName: string, min: number, max: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
      throw new Error(`Invalid ${fieldName}; expected number from ${min} to ${max}`);
    }

    return Number(parsed.toFixed(2));
  }

  private parseReason(value: any): string {
    if (typeof value !== 'string') {
      throw new Error('Invalid reason; expected string');
    }

    const reason = value.trim().replace(/\s+/g, ' ');
    if (reason.length === 0 || reason.length > 220) {
      throw new Error('Invalid reason length');
    }

    return reason;
  }

  private assertConfigured(): void {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not configured');
    }
  }

  private isRetryableOpenAIError(error: any): boolean {
    const status = error?.status ?? error?.response?.status;
    return status === 408 || status === 409 || status === 429 || status >= 500;
  }

  private formatOpenAIError(error: any): string {
    const status = error?.status ?? error?.response?.status;
    const code = error?.code ?? error?.error?.code;
    const message = error?.message ?? 'Unknown OpenAI error';
    return JSON.stringify({ status, code, message });
  }

  private delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  async getLatestAnalysis(symbol: string): Promise<any> {
    return this.aiAnalysisModel
      .findOne({ symbol })
      .sort({ timestamp: -1 })
      .exec();
  }

  async getAnalysisHistory(symbol: string, limit: number = 50): Promise<any[]> {
    return this.aiAnalysisModel
      .find({ symbol })
      .sort({ timestamp: -1 })
      .limit(limit)
      .exec();
  }

  async getAnalysisHistoryPage(filters: AIAnalysisHistoryFilters): Promise<any> {
    const page = Number.isFinite(filters.page) && filters.page > 0 ? Math.floor(filters.page) : 1;
    const pageSize = Number.isFinite(filters.pageSize) && filters.pageSize > 0
      ? Math.min(Math.floor(filters.pageSize), 100)
      : 25;
    const query: any = {};

    if (filters.symbol) {
      query.symbol = filters.symbol;
    }

    if (filters.decision && ['YES', 'NO'].includes(filters.decision)) {
      query.decision = filters.decision;
    }

    if (filters.dateFrom || filters.dateTo) {
      query.timestamp = {};
      if (filters.dateFrom) {
        query.timestamp.$gte = new Date(filters.dateFrom);
      }
      if (filters.dateTo) {
        const dateTo = new Date(filters.dateTo);
        dateTo.setHours(23, 59, 59, 999);
        query.timestamp.$lte = dateTo;
      }
    }

    const [totalRecords, summaryRows] = await Promise.all([
      this.aiAnalysisModel.countDocuments(query).exec(),
      this.aiAnalysisModel.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            yesCount: { $sum: { $cond: [{ $eq: ['$decision', 'YES'] }, 1, 0] } },
            noCount: { $sum: { $cond: [{ $eq: ['$decision', 'NO'] }, 1, 0] } },
            averageConfidence: { $avg: '$confidence' },
            averageTrendStrength: { $avg: '$trendStrength' },
            averageWhipsawProbability: { $avg: '$whipsawProbability' },
          },
        },
      ]).exec(),
    ]);
    const totalPages = totalRecords > 0 ? Math.ceil(totalRecords / pageSize) : 0;
    const items = await this.aiAnalysisModel
      .find(query)
      .sort({ timestamp: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .exec();
    const summary = summaryRows[0] || {};
    const yesCount = summary.yesCount || 0;

    return {
      totalRecords,
      totalPages,
      currentPage: page,
      summary: {
        totalAnalyses: totalRecords,
        yesPredictions: yesCount,
        noPredictions: summary.noCount || 0,
        yesPercentage: totalRecords > 0 ? Number(((yesCount / totalRecords) * 100).toFixed(2)) : 0,
        averageConfidence: Number((summary.averageConfidence || 0).toFixed(2)),
        averageTrendStrength: Number((summary.averageTrendStrength || 0).toFixed(2)),
        averageWhipsawProbability: Number((summary.averageWhipsawProbability || 0).toFixed(2)),
      },
      items,
    };
  }

  canAnalyze(symbol?: string): boolean {
    const now = Date.now();
    const analysisTimes = Array.from(this.lastAnalysisTimeBySymbol.values());
    const lastAnalysisTime = symbol
      ? this.lastAnalysisTimeBySymbol.get(symbol) || 0
      : analysisTimes.length > 0 ? Math.min(...analysisTimes) : 0;
    return now - lastAnalysisTime >= this.analysisInterval;
  }

  getTimeUntilNextAnalysis(symbol?: string): number {
    const now = Date.now();
    const analysisTimes = Array.from(this.lastAnalysisTimeBySymbol.values());
    const lastAnalysisTime = symbol
      ? this.lastAnalysisTimeBySymbol.get(symbol) || 0
      : analysisTimes.length > 0 ? Math.min(...analysisTimes) : 0;
    const timeSinceLastAnalysis = now - lastAnalysisTime;
    const timeUntilNext = this.analysisInterval - timeSinceLastAnalysis;
    return Math.max(0, timeUntilNext);
  }
}
