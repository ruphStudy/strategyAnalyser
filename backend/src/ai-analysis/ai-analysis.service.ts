import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import OpenAI from 'openai';
import { AIAnalysis, AIAnalysisDocument } from './schemas/ai-analysis.schema';

interface AIResponse {
  decision: 'YES' | 'NO';
  confidence: number;
  trendStrength: number;
  whipsawProbability: number;
  reason: string;
}

@Injectable()
export class AIAnalysisService {
  private logger = new Logger('AIAnalysisService');
  private openai: OpenAI;
  private analysisInterval: number;
  private lastAnalysisTime: number = 0;

  constructor(
    @InjectModel(AIAnalysis.name)
    private aiAnalysisModel: Model<AIAnalysisDocument>,
  ) {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    this.analysisInterval = parseInt(process.env.AI_ANALYSIS_INTERVAL_MINUTES || '15') * 60 * 1000;
  }

  async analyzeMarketConditions(
    symbol: string,
    marketSummary: any,
  ): Promise<AIResponse> {
    const now = Date.now();
    
    // Check if enough time has passed since last analysis
    if (now - this.lastAnalysisTime < this.analysisInterval) {
      this.logger.debug('Analysis interval not reached yet');
      return {
        decision: 'NO',
        confidence: 0,
        trendStrength: 0,
        whipsawProbability: 0,
        reason: 'Waiting for next analysis interval',
      };
    }

    this.lastAnalysisTime = now;

    try {
      const prompt = this.buildPrompt(symbol, marketSummary);
      
      this.logger.debug(`Sending analysis request to OpenAI for ${symbol}`);

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo',
        messages: [
          {
            role: 'system',
            content:
              'You are an experienced quantitative trading analyst. Respond only with valid JSON.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 500,
      });

      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error('Empty response from OpenAI');
      }

      // Parse JSON response
      const aiResponse = this.parseAIResponse(content);
      
      this.logger.debug(`AI Decision: ${aiResponse.decision}, Confidence: ${aiResponse.confidence}`);

      // Store analysis in database
      await this.aiAnalysisModel.create({
        symbol,
        timestamp: new Date(),
        decision: aiResponse.decision,
        confidence: aiResponse.confidence,
        trendStrength: aiResponse.trendStrength,
        whipsawProbability: aiResponse.whipsawProbability,
        reason: aiResponse.reason,
        marketSummary,
        openAIResponse: content,
      });

      return aiResponse;
    } catch (error) {
      this.logger.error('Failed to analyze market conditions', error);
      throw error;
    }
  }

  private buildPrompt(symbol: string, marketSummary: any): string {
    return `Analyze whether the following paired trading strategy has a high probability of success on ${symbol}.

Current Market Conditions:
Price: $${marketSummary.price}
EMA20: ${marketSummary.ema20.toFixed(2)}
EMA50: ${marketSummary.ema50.toFixed(2)}
RSI14: ${marketSummary.rsi14.toFixed(2)}
ATR14: ${marketSummary.atr14.toFixed(2)}
MACD: ${marketSummary.macd.toFixed(4)}
ADX14: ${marketSummary.adx14.toFixed(2)}
VWAP: ${marketSummary.vwap.toFixed(2)}
Average Volume: ${marketSummary.averageVolume.toFixed(0)}
Average Candle Size: ${marketSummary.averageCandleSize.toFixed(2)}
Upper Wick %: ${marketSummary.upperWickPercent.toFixed(2)}%
Lower Wick %: ${marketSummary.lowerWickPercent.toFixed(2)}%

Trading Strategy:
- BUY Order: Entry at current market price, SL 1% below entry, Target 3% above entry
- SELL Order: Entry at current market price, SL 1% above entry, Target 3% below entry
- Both orders placed simultaneously
- Duration: Until either SL or Target is hit

Determine whether current market conditions suggest that one side is likely to hit target before BOTH trades hit stop loss due to whipsaw.

Respond ONLY with valid JSON in this exact format:
{
  "decision": "YES" or "NO",
  "confidence": 0 to 100,
  "trendStrength": 0 to 100,
  "whipsawProbability": 0 to 100,
  "reason": "Brief explanation of your analysis"
}`;
  }

  private parseAIResponse(content: string): AIResponse {
    try {
      // Extract JSON from response (in case there's extra text)
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Validate response structure
      if (
        !parsed.decision ||
        parsed.confidence === undefined ||
        parsed.trendStrength === undefined ||
        parsed.whipsawProbability === undefined ||
        !parsed.reason
      ) {
        throw new Error('Invalid response structure');
      }

      // Validate decision
      if (!['YES', 'NO'].includes(parsed.decision)) {
        throw new Error('Invalid decision value');
      }

      // Validate numeric ranges
      const confidence = Math.min(100, Math.max(0, parsed.confidence));
      const trendStrength = Math.min(100, Math.max(0, parsed.trendStrength));
      const whipsawProbability = Math.min(100, Math.max(0, parsed.whipsawProbability));

      return {
        decision: parsed.decision,
        confidence,
        trendStrength,
        whipsawProbability,
        reason: parsed.reason,
      };
    } catch (error) {
      this.logger.error('Failed to parse AI response', error);
      throw new Error(`Invalid AI response format: ${error.message}`);
    }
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

  canAnalyze(): boolean {
    const now = Date.now();
    return now - this.lastAnalysisTime >= this.analysisInterval;
  }

  getTimeUntilNextAnalysis(): number {
    const now = Date.now();
    const timeSinceLastAnalysis = now - this.lastAnalysisTime;
    const timeUntilNext = this.analysisInterval - timeSinceLastAnalysis;
    return Math.max(0, timeUntilNext);
  }
}
