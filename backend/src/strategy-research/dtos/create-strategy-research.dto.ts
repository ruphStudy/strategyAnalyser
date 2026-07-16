import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateStrategyResearchDto {
  @IsString()
  stock: string;

  @IsString()
  timeframe: string;

  @IsInt()
  @Min(1)
  historicalPeriodDays: number;

  @IsOptional()
  @IsString()
  symbolName?: string;
}

export class UpdateStrategyStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE', 'ARCHIVED'])
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}