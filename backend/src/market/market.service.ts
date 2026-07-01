import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MarketTick, MarketTickDocument } from './schemas/market-tick.schema';
import { IMarketDataProvider } from './interfaces/market-data-provider.interface';
import { UpstoxMarketDataProvider } from './providers/upstox-market-data.provider';
import { MarketTickDto, CandleDto } from '../common/dtos/market.dto';

@Injectable()
export class MarketService implements OnModuleInit, OnModuleDestroy {
  private logger = new Logger('MarketService');
  private marketDataProvider: IMarketDataProvider;
  private currentSymbol: string;
  private isConnected = false;

  constructor(
    @InjectModel(MarketTick.name)
    private marketTickModel: Model<MarketTickDocument>,
    private readonly upstoxMarketDataProvider: UpstoxMarketDataProvider,
    private readonly configService: ConfigService,
  ) {
    this.marketDataProvider = this.upstoxMarketDataProvider;
    this.currentSymbol = this.configService.get<string>('DEFAULT_STOCK_SYMBOL') || 'SBIN-EQ';
  }

  async onModuleInit() {
    await this.connectToMarket();
  }

  async onModuleDestroy() {
    await this.disconnectFromMarket();
  }

  private async connectToMarket(): Promise<void> {
    try {
      await this.marketDataProvider.connect();
      this.isConnected = true;

      // Setup event listeners
      this.marketDataProvider.onTick((tick) => this.handleTick(tick));
      this.marketDataProvider.onError((error) => this.handleError(error));
      this.marketDataProvider.onConnect(() => {
        this.logger.log('Market data provider connected');
        this.isConnected = true;
      });
      this.marketDataProvider.onDisconnect(() => {
        this.logger.log('Market data provider disconnected');
        this.isConnected = false;
      });

      // Subscribe to default symbol
      await this.marketDataProvider.subscribe(this.currentSymbol);
      this.logger.log(`Connected to market data for ${this.currentSymbol}`);
    } catch (error) {
      this.logger.error('Failed to connect to market', error);
    }
  }

  private async disconnectFromMarket(): Promise<void> {
    try {
      await this.marketDataProvider.disconnect();
      this.isConnected = false;
      this.logger.log('Disconnected from market data');
    } catch (error) {
      this.logger.error('Failed to disconnect from market', error);
    }
  }

  private async handleTick(tick: MarketTickDto): Promise<void> {
    this.logger.debug(`Received tick for ${tick.symbol}: price=${tick.price}, volume=${tick.volume}`);
    // Store tick in database
    await this.marketTickModel.create({
      symbol: tick.symbol,
      price: tick.price,
      volume: tick.volume,
      bid: tick.bid,
      ask: tick.ask,
      timestamp: new Date(tick.timestamp),
    });
  }

  private handleError(error: any): void {
    this.logger.error('Market data error', error);
  }

  async switchSymbol(symbol: string): Promise<void> {
    if (this.currentSymbol !== symbol) {
      try {
        await this.marketDataProvider.unsubscribe(this.currentSymbol);
        this.currentSymbol = symbol;
        await this.marketDataProvider.subscribe(symbol);
        this.logger.log(`Switched to symbol: ${symbol}`);
      } catch (error) {
        this.logger.error('Failed to switch symbol', error);
        throw error;
      }
    }
  }

  async getHistoricalCandles(symbol: string, count: number = 100): Promise<CandleDto[]> {
    return this.marketDataProvider.fetchHistoricalCandles(symbol, count);
  }

  async getLatestTicks(symbol: string, limit: number = 100): Promise<any[]> {
    return this.marketTickModel
      .find({ symbol })
      .sort({ timestamp: -1 })
      .limit(limit)
      .exec();
  }

  async getTicksByTimeRange(
    symbol: string,
    startTime: Date,
    endTime: Date,
  ): Promise<any[]> {
    return this.marketTickModel
      .find({
        symbol,
        timestamp: { $gte: startTime, $lte: endTime },
      })
      .sort({ timestamp: 1 })
      .exec();
  }

  getCurrentSymbol(): string {
    return this.currentSymbol;
  }

  isMarketConnected(): boolean {
    return this.isConnected;
  }
}
