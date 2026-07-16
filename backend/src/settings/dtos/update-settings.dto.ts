import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const MAX_WATCHLIST_SIZE = 25;

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_]+\|[A-Za-z0-9_: -]+$/)
  selectedStock?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_WATCHLIST_SIZE)
  @IsString({ each: true })
  @Matches(/^[A-Z_]+\|[A-Za-z0-9_: -]+$/, { each: true })
  watchlist?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  derivativeLots?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(10)
  buySLPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(20)
  buyTargetPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(10)
  sellSLPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(20)
  sellTargetPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  aiAnalysisIntervalMinutes?: number;
}