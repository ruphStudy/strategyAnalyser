import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'events';
import WebSocket from 'ws';
import protobuf, { Type } from 'protobufjs';
import { CandleDto, MarketTickDto } from '../../common/dtos/market.dto';
import { IMarketDataProvider } from '../interfaces/market-data-provider.interface';
import { HistoricalCandleService } from './historical-candle.service';
import { UpstoxAuthService } from './upstox-auth.service';
import { UpstoxTickMapper } from './upstox-tick-mapper';

const DEFAULT_UPSTOX_PROTOBUF_SCHEMA = `syntax = "proto3";
package com.upstox.marketdatafeederv3udapi.rpc.proto;

message LTPC {
  double ltp = 1;
  int64 ltt = 2;
  int64 ltq = 3;
  double cp = 4;
}

message MarketLevel {
  repeated Quote bidAskQuote = 1;
}

message MarketOHLC {
  repeated OHLC ohlc = 1;
}

message Quote {
  int64 bidQ = 1;
  double bidP = 2;
  int64 askQ = 3;
  double askP = 4;
}

message OptionGreeks {
  double delta = 1;
  double theta = 2;
  double gamma = 3;
  double vega = 4;
  double rho = 5;
}

message OHLC {
  string interval = 1;
  double open = 2;
  double high = 3;
  double low = 4;
  double close = 5;
  int64 vol = 6;
  int64 ts = 7;
}

enum Type {
  initial_feed = 0;
  live_feed = 1;
  market_info = 2;
}

message MarketFullFeed {
  LTPC ltpc = 1;
  MarketLevel marketLevel = 2;
  OptionGreeks optionGreeks = 3;
  MarketOHLC marketOHLC = 4;
  double atp = 5;
  int64 vtt = 6;
  double oi = 7;
  double iv = 8;
  double tbq = 9;
  double tsq = 10;
}

message IndexFullFeed {
  LTPC ltpc = 1;
  MarketOHLC marketOHLC = 2;
}

message FullFeed {
  oneof FullFeedUnion {
    MarketFullFeed marketFF = 1;
    IndexFullFeed indexFF = 2;
  }
}

message FirstLevelWithGreeks {
  LTPC ltpc = 1;
  Quote firstDepth = 2;
  OptionGreeks optionGreeks = 3;
  int64 vtt = 4;
  double oi = 5;
  double iv = 6;
}

message Feed {
  oneof FeedUnion {
    LTPC ltpc = 1;
    FullFeed fullFeed = 2;
    FirstLevelWithGreeks firstLevelWithGreeks = 3;
  }
  RequestMode requestMode = 4;
}

enum RequestMode {
  ltpc = 0;
  full_d5 = 1;
  option_greeks = 2;
  full_d30 = 3;
}

enum MarketStatus {
  PRE_OPEN_START = 0;
  PRE_OPEN_END = 1;
  NORMAL_OPEN = 2;
  NORMAL_CLOSE = 3;
  CLOSING_START = 4;
  CLOSING_END = 5;
}

message MarketInfo {
  map<string, MarketStatus> segmentStatus = 1;
}

message FeedResponse {
  Type type = 1;
  map<string, Feed> feeds = 2;
  int64 currentTs = 3;
  MarketInfo marketInfo = 4;
}
`;

const DEFAULT_PROTO_MESSAGE_TYPE = 'FeedResponse';

@Injectable()
export class UpstoxMarketDataProvider implements IMarketDataProvider {
  private readonly logger = new Logger(UpstoxMarketDataProvider.name);
  private readonly tickCallbacks: Array<(tick: MarketTickDto) => void> = [];
  private readonly errorCallbacks: Array<(error: any) => void> = [];
  private readonly connectCallbacks: Array<() => void> = [];
  private readonly disconnectCallbacks: Array<() => void> = [];
  private readonly emitter = new EventEmitter();

  private wsConnection: WebSocket | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private readonly reconnectIntervalMs = 5000;
  private isConnecting = false;
  private activeSymbol: string | null = null;
  private readonly connectionTimeoutMs = 10000;
  private protobufMessageType: Type | null = null;

  constructor(
    private readonly authService: UpstoxAuthService,
    private readonly historicalCandleService: HistoricalCandleService,
    private readonly configService: ConfigService,
  ) {}

  async connect(): Promise<void> {
    if (this.wsConnection && this.wsConnection.readyState === WebSocket.OPEN) {
      this.logger.debug('WebSocket already connected');
      return;
    }

    if (this.isConnecting) {
      this.logger.debug('WebSocket connection already in progress');
      return;
    }

    this.isConnecting = true;

    try {
      await this.loadProtobufSchemaIfConfigured();

      const token = await this.authService.getValidAccessToken();
      if (!token) {
        throw new Error('Upstox access token unavailable');
      }

      const feedUrl = await this.authService.getAuthorizedMarketFeedUrl(token);
      const safeWsUrl = feedUrl.replace(/(code|access_token|requestId)=[^&]+/g, '$1=<redacted>');

      this.logger.log('Connecting to Upstox market feed');
      this.logger.debug({ feedUrl, safeWsUrl, feedUrlLength: feedUrl.length, tokenPresent: Boolean(token) });
      this.wsConnection = new WebSocket(feedUrl);

      this.wsConnection.on('open', () => {
        this.logger.log('Upstox WebSocket connected');
        this.reconnectAttempts = 0;
        this.isConnecting = false;
        this.connectCallbacks.forEach((cb) => cb());
      });

      this.wsConnection.on('message', (data: WebSocket.Data) => {
        if (typeof data === 'string') {
          this.handleMessage(data);
          return;
        }

        if (this.protobufMessageType && data instanceof Buffer) {
          try {
            const decoded = this.protobufMessageType.decode(data);
            const object = this.protobufMessageType.toObject(decoded, {
              longs: String,
              enums: String,
              bytes: String,
            });
            this.handleMessage(JSON.stringify(object));
            return;
          } catch (protobufError: any) {
            this.logger.warn('Failed to decode protobuf message from Upstox feed', protobufError?.message);
          }
        }

        const raw = data instanceof Buffer ? data.toString('utf8') : String(data);
        this.handleMessage(raw);
      });

      this.wsConnection.on('error', (error) => {
        this.logger.error('Upstox WebSocket error', error);
        if ((error as any)?.code) {
          this.logger.debug(`WebSocket error code: ${(error as any).code}`);
        }
        this.errorCallbacks.forEach((cb) => cb(error));
      });

      this.wsConnection.on('close', () => {
        this.logger.warn('Upstox WebSocket closed');
        this.isConnecting = false;
        this.disconnectCallbacks.forEach((cb) => cb());
        this.attemptReconnect();
      });

      await this.waitForOpenConnection();
    } catch (error: any) {
      this.isConnecting = false;
      this.logger.error('Failed to connect to Upstox market feed', error?.message || error);
      this.logger.debug({
        errorCode: error?.code,
        errorStack: error?.stack,
        errorResponse: error?.response?.data ?? error?.response,
      });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.wsConnection) {
      this.wsConnection.removeAllListeners();
      this.wsConnection.close();
      this.wsConnection = null;
    }

    this.activeSymbol = null;
    this.logger.log('Disconnected from Upstox market feed');
  }

  async reconnect(): Promise<void> {
    await this.disconnect();
    await this.connect();
  }

  async subscribe(symbol: string): Promise<void> {
    if (!this.wsConnection || this.wsConnection.readyState !== WebSocket.OPEN) {
      throw new Error('Upstox WebSocket is not connected');
    }

    this.activeSymbol = symbol;
    this.logger.log(`Subscribing to ${symbol}`);

    const payload = {
      guid: `sub-${Date.now()}`,
      method: 'sub',
      data: {
        mode: 'ltpc',
        instrumentKeys: [symbol],
      },
    };

    this.wsConnection.send(JSON.stringify(payload));
  }

  async unsubscribe(symbol: string): Promise<void> {
    if (!this.wsConnection || this.wsConnection.readyState !== WebSocket.OPEN) {
      return;
    }

    this.logger.log(`Unsubscribing from ${symbol}`);
    const payload = {
      guid: `unsub-${Date.now()}`,
      method: 'unsub',
      data: {
        mode: 'ltpc',
        instrumentKeys: [symbol],
      },
    };

    this.wsConnection.send(JSON.stringify(payload));
  }

  async fetchHistoricalCandles(symbol: string, count = 100): Promise<CandleDto[]> {
    return this.historicalCandleService.getHistoricalCandles(symbol, count);
  }

  onTick(callback: (tick: MarketTickDto) => void): void {
    this.tickCallbacks.push(callback);
  }

  onError(callback: (error: any) => void): void {
    this.errorCallbacks.push(callback);
  }

  onConnect(callback: () => void): void {
    this.connectCallbacks.push(callback);
  }

  onDisconnect(callback: () => void): void {
    this.disconnectCallbacks.push(callback);
  }

  private waitForOpenConnection(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('WebSocket connection timeout'));
      }, this.connectionTimeoutMs);

      this.wsConnection?.once('open', () => {
        clearTimeout(timeout);
        resolve();
      });

      this.wsConnection?.once('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }

  private async loadProtobufSchemaIfConfigured(): Promise<void> {
    const schemaPath = this.configService.get<string>('UPSTOX_PROTOBUF_SCHEMA_PATH');
    const messageTypeName = this.configService.get<string>('UPSTOX_PROTOBUF_MESSAGE_TYPE') || DEFAULT_PROTO_MESSAGE_TYPE;

    try {
      const root = schemaPath
        ? await protobuf.load(schemaPath)
        : protobuf.parse(DEFAULT_UPSTOX_PROTOBUF_SCHEMA).root;

      this.protobufMessageType = root.lookupType(messageTypeName);
      this.logger.log(`Loaded protobuf message type ${messageTypeName}${schemaPath ? ` from ${schemaPath}` : ' from built-in schema'}`);
    } catch (error: any) {
      this.logger.warn('Unable to load protobuf schema for Upstox feed decoding', error.message);
      this.protobufMessageType = null;
    }
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.error('Max reconnect attempts reached for Upstox WebSocket');
      return;
    }

    this.reconnectAttempts += 1;
    this.logger.warn(`Reconnect attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}`);

    setTimeout(() => {
      this.connect().catch((error) => {
        this.logger.error('Reconnect failed', error?.message || error);
      });
    }, this.reconnectIntervalMs);
  }

  private handleMessage(raw: string): void {
    try {
      const payload = JSON.parse(raw);
      const tick = UpstoxTickMapper.mapFeedToMarketTick(payload, this.activeSymbol || 'UNKNOWN');
      if (tick) {
        this.tickCallbacks.forEach((cb) => cb(tick));
      } else {
        this.logger.debug('Received WebSocket payload that did not map to a tick', {
          rawPayload: payload,
          payloadType: payload?.type,
          feedKeys: payload?.feeds ? Object.keys(payload.feeds) : undefined,
        });
      }
    } catch (error: any) {
      this.logger.warn('Unable to parse WebSocket message', error?.message);
      this.logger.debug({ raw });
    }
  }
}
