import { Injectable } from '@nestjs/common';
import { UpstoxMarketDataProvider as ProductionUpstoxMarketDataProvider } from './upstox-market-data.provider';

@Injectable()
export class UpstoxMarketDataProvider extends ProductionUpstoxMarketDataProvider {}
