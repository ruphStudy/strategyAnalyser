import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { IMarketDataProvider } from './interfaces/market-data-provider.interface';
import { UpstoxMarketDataProvider } from './providers/upstox-market-data.provider';
import { MarketTickDto, CandleDto } from '../common/dtos/market.dto';
import { MarketStateService } from './market-state.service';
import { MarketGateway } from './market.gateway';

export interface InstrumentSearchResult {
  instrumentKey: string;
  tradingSymbol: string;
  displayName: string;
  exchange: string;
  instrumentType: string;
  lotSize?: number;
  isDerivative?: boolean;
}

export interface ResolvedOrderQuantity {
  inputQuantity: number;
  actualQuantity: number;
  lotSize?: number;
  lots?: number;
  isDerivative: boolean;
}

const MAX_WATCHLIST_SIZE = 25;
const UPSTOX_INSTRUMENT_SEARCH_URL = 'https://api.upstox.com/v2/instruments/search';

@Injectable()
export class MarketService implements OnModuleInit, OnModuleDestroy {
  private logger = new Logger('MarketService');
  private marketDataProvider: IMarketDataProvider;
  private currentSymbol: string;
  private watchlist: string[];
  private isConnected = false;
  private tickCallbacks: Array<(tick: MarketTickDto) => void | Promise<void>> = [];
  private subscribedSymbols = new Set<string>();
  private isProviderCallbackRegistered = false;
  private instrumentMetadata = new Map<string, InstrumentSearchResult>();

  constructor(
    private readonly upstoxMarketDataProvider: UpstoxMarketDataProvider,
    private readonly configService: ConfigService,
    private readonly marketStateService: MarketStateService,
    private readonly marketGateway: MarketGateway,
  ) {
    this.marketDataProvider = this.upstoxMarketDataProvider;
    this.currentSymbol = this.configService.get<string>('DEFAULT_STOCK_SYMBOL') || 'NSE_EQ|INE848E01016';
    this.watchlist = [this.currentSymbol];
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

      if (!this.isProviderCallbackRegistered) {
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
        this.isProviderCallbackRegistered = true;
      }

      // Subscribe to live data first (non-blocking, highest priority)
      for (const symbol of this.watchlist) {
        await this.marketDataProvider.subscribe(symbol);
        this.subscribedSymbols.add(symbol);
      }
      this.logger.log(`Connected to market data for ${this.watchlist.join(', ')}`);

      // Load historical candles in background (non-blocking, don't delay live data)
      for (const symbol of this.watchlist) {
        this.loadHistoricalCandlesForSymbol(symbol).catch((error) => {
          this.logger.error(`Background historical load failed for ${symbol}`, error);
        });
      }
    } catch (error) {
      this.logger.error('Failed to connect to market', error);
    }
  }

  private async loadHistoricalCandlesForSymbol(symbol: string): Promise<void> {
    try {
      this.logger.log(`Loading historical candles for ${symbol}...`);
      const historicalCandles = await this.marketDataProvider.fetchHistoricalCandles(symbol, 100);
      this.marketStateService.initializeHistoricalCandles(symbol, historicalCandles);
      this.logger.log(
        `Historical candles loaded for ${symbol}: ${historicalCandles.length} candles`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to load historical candles for ${symbol}, will build from live ticks`,
        error,
      );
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
    this.logger.debug(`Market Tick Received for ${tick.symbol}: price=${tick.price}, volume=${tick.volume}`);
    this.marketStateService.processTick(tick);

    try {
      for (const callback of this.tickCallbacks) {
        await callback(tick);
      }
    } catch (error) {
      this.logger.error(`Any Exception while processing market tick for ${tick.symbol}`, error);
      throw error;
    }

    this.marketGateway.broadcastMarketState(this.marketStateService.getSnapshot(tick.symbol));
  }

  onTick(callback: (tick: MarketTickDto) => void | Promise<void>): void {
    this.tickCallbacks.push(callback);
  }

  private handleError(error: any): void {
    this.logger.error('Market data error', error);
  }

  async switchSymbol(symbol: string): Promise<void> {
    await this.setWatchlist([symbol]);
  }

  async setWatchlist(symbols: string[]): Promise<void> {
    const nextWatchlist = Array.from(new Set(symbols)).slice(0, MAX_WATCHLIST_SIZE);
    if (nextWatchlist.length === 0) {
      return;
    }

    const toUnsubscribe = this.watchlist.filter((symbol) => !nextWatchlist.includes(symbol));
    const toSubscribe = nextWatchlist.filter((symbol) => !this.watchlist.includes(symbol));

    try {
      if (this.isConnected) {
        for (const symbol of toUnsubscribe) {
          await this.marketDataProvider.unsubscribe(symbol);
          this.subscribedSymbols.delete(symbol);
        }
        // Subscribe to live data first, load historical in background
        for (const symbol of toSubscribe) {
          await this.marketDataProvider.subscribe(symbol);
          this.subscribedSymbols.add(symbol);
          this.loadHistoricalCandlesForSymbol(symbol).catch((error) => {
            this.logger.error(`Background historical load failed for ${symbol}`, error);
          });
        }
      }

      this.watchlist = nextWatchlist;
      this.currentSymbol = nextWatchlist[0];
      this.logger.log(`Watchlist updated: ${nextWatchlist.join(', ')}`);
    } catch (error) {
      this.logger.error('Failed to update watchlist', error);
      throw error;
    }
  }

  async getHistoricalCandles(symbol: string, count: number = 100): Promise<CandleDto[]> {
    return this.marketDataProvider.fetchHistoricalCandles(symbol, count);
  }

  async searchInstruments(query: string): Promise<InstrumentSearchResult[]> {
    const searchQuery = this.normalizeInstrumentSearchQuery(query);
    if (!searchQuery) {
      this.logger.warn(`Empty search query provided`);
      return [];
    }

    try {
      const token = this.configService.get<string>('UPSTOX_ACCESS_TOKEN');
      if (!token) {
        this.logger.error('UPSTOX_ACCESS_TOKEN not configured');
        return [];
      }

      this.logger.log(`Searching Upstox for: "${searchQuery}"`);
      
      const response = await axios.get(UPSTOX_INSTRUMENT_SEARCH_URL, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
        },
        params: {
          query: searchQuery,
        },
        timeout: 10000,
      });

      const instruments = Array.isArray(response.data?.data) ? response.data.data : [];
      this.logger.log(`Upstox returned ${instruments.length} results for "${searchQuery}"`);

      const results = instruments
        .map((instrument: any) => this.mapInstrumentSearchResult(instrument))
        .filter((instrument) => instrument.instrumentKey && instrument.tradingSymbol);

      results.forEach((instrument) => this.instrumentMetadata.set(instrument.instrumentKey, instrument));
      
      return results;
    } catch (error: any) {
      this.logger.error(`Instrument search failed for query: ${searchQuery}`, error.message);
      if (error.response) {
        this.logger.error(`Upstox API error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
      }
      return [];
    }
  }

  async resolveOrderQuantity(symbol: string, equityQuantity: number, derivativeLots?: number): Promise<ResolvedOrderQuantity> {
    const metadata = await this.getInstrumentMetadata(symbol);
    const isDerivative = Boolean(metadata?.isDerivative);
    const lotSize = Number(metadata?.lotSize || 0);
    const effectiveInput = isDerivative && derivativeLots != null ? derivativeLots : equityQuantity;
    const quantity = Math.max(1, Math.floor(Number(effectiveInput) || 1));

    if (!isDerivative) {
      return { inputQuantity: quantity, actualQuantity: quantity, isDerivative: false };
    }

    if (!Number.isFinite(lotSize) || lotSize <= 0) {
      this.logger.warn(`Lot size unavailable for derivative ${symbol}; using entered value as actual quantity`);
      return { inputQuantity: quantity, actualQuantity: quantity, isDerivative: true };
    }

    return {
      inputQuantity: quantity,
      actualQuantity: quantity * lotSize,
      lotSize,
      lots: quantity,
      isDerivative: true,
    };
  }

  private async getInstrumentMetadata(symbol: string): Promise<InstrumentSearchResult | null> {
    const cached = this.instrumentMetadata.get(symbol);
    if (cached) {
      return cached;
    }

    // Don't search for instrument keys - they should already be cached
    // Searching by instrument key format doesn't work well with the API
    return null;
  }

  async resolveInstrumentLabels(instrumentKeys: string[]): Promise<InstrumentSearchResult[]> {
    const results: InstrumentSearchResult[] = [];

    for (const key of instrumentKeys) {
      const cached = this.instrumentMetadata.get(key);
      if (cached) {
        results.push(cached);
      }
      // Don't search for instrument keys that aren't cached
      // They should have been cached when first selected via search
      // Searching by instrument key format doesn't work with the API
    }

    return results;
  }

  private mapInstrumentSearchResult(instrument: any): InstrumentSearchResult {
    const instrumentKey = String(instrument.instrument_key || '');
    const segment = String(instrument.segment || '');
    const instrumentType = this.mapInstrumentType(segment);
    const lotSize = this.resolveLotSize(instrument);
    return {
      instrumentKey,
      tradingSymbol: this.resolveTradingSymbol(instrument),
      displayName: String(instrument.name || instrument.short_name || instrument.trading_symbol || ''),
      exchange: String(instrument.exchange || ''),
      instrumentType,
      lotSize,
      isDerivative: this.isDerivativeInstrument(instrumentKey, segment, instrumentType),
    };
  }

  private resolveLotSize(instrument: any): number | undefined {
    const lotSize = Number(instrument.lot_size ?? instrument.lotSize ?? instrument.minimum_lot ?? instrument.min_lot_size ?? 0);
    return Number.isFinite(lotSize) && lotSize > 0 ? lotSize : undefined;
  }

  private isDerivativeInstrument(instrumentKey: string, segment: string, instrumentType: string): boolean {
    const normalized = `${instrumentKey} ${segment} ${instrumentType}`.toUpperCase();
    return normalized.includes('_FO|') || normalized.includes('NFO') || normalized.includes('BFO') || normalized.includes('FUT') || normalized.includes('OPT') || normalized.includes('OPTION');
  }

  private normalizeInstrumentSearchQuery(query: string): string {
    const normalizedQuery = String(query || '').trim();
    if (!normalizedQuery) {
      return '';
    }

    // If query contains pipe (instrument key format), extract just the ISIN/symbol part
    // But limit length to avoid issues
    if (normalizedQuery.includes('|')) {
      const parts = normalizedQuery.split('|');
      if (parts.length >= 2) {
        // Try to extract trading symbol if available, otherwise use ISIN
        return parts[parts.length - 1].trim().slice(0, 50);
      }
    }

    return normalizedQuery.slice(0, 50);
  }

  private getInstrumentSearchQueries(searchQuery: string): string[] {
    const normalized = searchQuery.trim();
    const compact = normalized.replace(/\s+/g, '').toLowerCase();
    const candidates = [normalized];

    if (compact.endsWith('nifty') && compact.length > 'nifty'.length) {
      candidates.push(compact.slice(0, -'nifty'.length));
    }

    if (compact.startsWith('nifty') && compact.length > 'nifty'.length) {
      candidates.push(compact.slice('nifty'.length));
    }

    return Array.from(new Set(candidates.filter(Boolean))).slice(0, 3);
  }

  private resolveTradingSymbol(instrument: any): string {
    const tradingSymbol = String(instrument.trading_symbol || '').trim();
    const instrumentKey = String(instrument.instrument_key || '').trim();
    const displayName = String(instrument.name || instrument.short_name || '').trim();

    if (tradingSymbol) {
      return tradingSymbol;
    }

    const normalizedIndexName = (instrumentKey.split('|').pop() || displayName).toLowerCase();
    const indexAliases: Record<string, string> = {
      'nifty bank': 'BANKNIFTY',
      'nifty fin service': 'FINNIFTY',
      'nifty midcap select': 'MIDCPNIFTY',
    };

    return indexAliases[normalizedIndexName] || displayName || instrumentKey;
  }

  private mapInstrumentType(segment: string): string {
    const segmentMap: Record<string, string> = {
      'EQ': 'Equity',
      'IDX': 'Index',
      'FUT': 'Future',
      'OPT': 'Option',
      'CE': 'Call Option',
      'PE': 'Put Option',
    };
    
    return segmentMap[segment] || segment || 'Unknown';
  }

  async getLatestTicks(symbol: string, limit: number = 100): Promise<any[]> {
    const latestTick = this.marketStateService.getLatestTick(symbol);
    if (!latestTick || latestTick.symbol !== symbol || limit <= 0) {
      return [];
    }

    return [latestTick];
  }

  async getTicksByTimeRange(
    symbol: string,
    startTime: Date,
    endTime: Date,
  ): Promise<any[]> {
    const latestTick = this.marketStateService.getLatestTick(symbol);
    if (
      !latestTick ||
      latestTick.symbol !== symbol ||
      latestTick.timestamp < startTime.getTime() ||
      latestTick.timestamp > endTime.getTime()
    ) {
      return [];
    }

    return [latestTick];
  }

  getCurrentSymbol(): string {
    return this.currentSymbol;
  }

  getWatchlist(): string[] {
    return this.watchlist;
  }

  async ensureSubscribed(symbol: string): Promise<void> {
    if (this.subscribedSymbols.has(symbol)) {
      this.logger.debug(`Subscription Started for ${symbol}: already subscribed`);
      return;
    }

    if (!this.isConnected) {
      await this.connectToMarket();
    }

    // Subscribe to live data first, load historical in background
    await this.marketDataProvider.subscribe(symbol);
    this.subscribedSymbols.add(symbol);
    this.logger.log(`Subscription Started for ${symbol}`);
    
    this.loadHistoricalCandlesForSymbol(symbol).catch((error) => {
      this.logger.error(`Background historical load failed for ${symbol}`, error);
    });
  }

  isMarketConnected(): boolean {
    return this.isConnected;
  }
}
