import { IsNumber, IsString } from 'class-validator';

export class MarketTickDto {
  @IsString()
  symbol: string;

  @IsNumber()
  price: number;

  @IsNumber()
  volume: number;

  @IsNumber()
  timestamp: number;

  @IsNumber()
  bid?: number;

  @IsNumber()
  ask?: number;
}

export class CandleDto {
  @IsString()
  symbol: string;

  @IsNumber()
  open: number;

  @IsNumber()
  high: number;

  @IsNumber()
  low: number;

  @IsNumber()
  close: number;

  @IsNumber()
  volume: number;

  @IsNumber()
  timestamp: number;
}
