import { ConfigService } from '@nestjs/config';

export interface UpstoxConfig {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  redirectUri: string;
  feedAuthorizeUrl?: string;
  feedAuthUrl?: string;
  feedUrl?: string;
  tokenValidateUrl?: string;
  refreshTokenUrl?: string;
  historicalCandleUrl?: string;
  subscriptionPayload?: Record<string, any>;
  protobufSchemaPath?: string;
  protobufMessageType?: string;
}

export const createUpstoxConfig = (configService: ConfigService): UpstoxConfig => {
  const subscriptionPayload = configService.get<string>('UPSTOX_SUBSCRIPTION_PAYLOAD');

  return {
    apiKey: configService.get<string>('UPSTOX_API_KEY') ?? '',
    apiSecret: configService.get<string>('UPSTOX_API_SECRET') ?? '',
    accessToken: configService.get<string>('UPSTOX_ACCESS_TOKEN') ?? '',
    redirectUri: configService.get<string>('UPSTOX_REDIRECT_URI') ?? 'http://localhost:5173',
    feedAuthorizeUrl:
      configService.get<string>('UPSTOX_FEED_AUTHORIZE_URL') ??
      configService.get<string>('UPSTOX_FEED_AUTH_URL') ??
      '',
    feedAuthUrl: configService.get<string>('UPSTOX_FEED_AUTH_URL') ?? '',
    feedUrl: configService.get<string>('UPSTOX_FEED_URL') ?? '',
    tokenValidateUrl: configService.get<string>('UPSTOX_TOKEN_VALIDATE_URL') ?? '',
    refreshTokenUrl: configService.get<string>('UPSTOX_REFRESH_TOKEN_URL') ?? '',
    historicalCandleUrl: configService.get<string>('UPSTOX_HISTORICAL_CANDLES_URL') ?? '',
    subscriptionPayload: subscriptionPayload ? JSON.parse(subscriptionPayload) : undefined,
    protobufSchemaPath: configService.get<string>('UPSTOX_PROTOBUF_SCHEMA_PATH') ?? '',
    protobufMessageType: configService.get<string>('UPSTOX_PROTOBUF_MESSAGE_TYPE') ?? '',
  };
};
