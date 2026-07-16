import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MarketModule } from './market/market.module';
import { IndicatorModule } from './indicator/indicator.module';
import { AiAnalysisModule } from './ai-analysis/ai-analysis.module';
import { SimulationModule } from './simulation/simulation.module';
import { TradeMonitorModule } from './trade-monitor/trade-monitor.module';
import { AnalysisModule } from './analysis/analysis.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { SettingsModule } from './settings/settings.module';
import { ReportModule } from './report/report.module';
import { StrategyResearchModule } from './strategy-research/strategy-research.module';
import { DirectionalTradingModule } from './directional-trading/directional-trading.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', 'backend/.env'],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGO_URI') || 'mongodb://localhost:27017/trading-simulator',
      }),
    }),
    MarketModule,
    IndicatorModule,
    AiAnalysisModule,
    SimulationModule,
    TradeMonitorModule,
    AnalysisModule,
    DashboardModule,
    SettingsModule,
    ReportModule,
    StrategyResearchModule,
    DirectionalTradingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
