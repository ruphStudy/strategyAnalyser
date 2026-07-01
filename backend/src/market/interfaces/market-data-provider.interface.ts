import { MarketTickDto, CandleDto } from '../../common/dtos/market.dto';

export interface IMarketDataProvider {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  reconnect(): Promise<void>;
  subscribe(symbol: string): Promise<void>;
  unsubscribe(symbol: string): Promise<void>;
  fetchHistoricalCandles(symbol: string, count: number): Promise<CandleDto[]>;
  onTick(callback: (tick: MarketTickDto) => void): void;
  onError(callback: (error: any) => void): void;
  onConnect(callback: () => void): void;
  onDisconnect(callback: () => void): void;
}
