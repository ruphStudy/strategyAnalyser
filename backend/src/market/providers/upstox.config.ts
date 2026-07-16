import { ConfigService } from '@nestjs/config';

export interface UpstoxConfig {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  redirectUri: string;
  tokenValidateUrl?: string;
  protobufSchemaPath?: string;
  protobufMessageType?: string;
}

export const createUpstoxConfig = (configService: ConfigService): UpstoxConfig => {
  return {
    apiKey: configService.get<string>('UPSTOX_API_KEY') ?? '',
    apiSecret: configService.get<string>('UPSTOX_API_SECRET') ?? '',
    accessToken: configService.get<string>('UPSTOX_ACCESS_TOKEN') ?? '',
    redirectUri: configService.get<string>('UPSTOX_REDIRECT_URI') ?? 'http://localhost:5173',
    tokenValidateUrl: configService.get<string>('UPSTOX_TOKEN_VALIDATE_URL') ?? '',
    protobufSchemaPath: configService.get<string>('UPSTOX_PROTOBUF_SCHEMA_PATH') ?? '',
    protobufMessageType: configService.get<string>('UPSTOX_PROTOBUF_MESSAGE_TYPE') ?? '',
  };
};
