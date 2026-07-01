import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createUpstoxConfig, UpstoxConfig } from './upstox.config';

const DEFAULT_UPSTOX_FEED_AUTHORIZE_URL = 'https://api.upstox.com/v3/feed/market-data-feed/authorize';
const DEFAULT_UPSTOX_TOKEN_VALIDATE_URL = 'https://api.upstox.com/v2/user/profile';

@Injectable()
export class UpstoxAuthService {
  private readonly logger = new Logger(UpstoxAuthService.name);
  private readonly config: UpstoxConfig;

  constructor(private readonly configService: ConfigService) {
    this.config = createUpstoxConfig(this.configService);
  }

  async validateAccessToken(): Promise<boolean> {
    if (!this.config.accessToken) {
      this.logger.warn('Upstox access token is missing');
      return false;
    }

    try {
      this.logger.debug('Validating Upstox access token');
      const response = await axios.get(this.config.tokenValidateUrl || DEFAULT_UPSTOX_TOKEN_VALIDATE_URL, {
        headers: {
          Authorization: `Bearer ${this.config.accessToken}`,
        },
        timeout: 10000,
      });

      this.logger.log(`Upstox token validation succeeded with status ${response.status}`);
      return response.status === 200;
    } catch (error: any) {
      const status = error?.response?.status;
      const statusText = error?.response?.statusText;
      const responseData = error?.response?.data;

      if (status === 401 || status === 403) {
        this.logger.warn('Upstox access token is invalid or expired');
      } else {
        this.logger.warn(`Upstox token validation failed: ${error.message}`);
      }

      this.logger.debug({
        status,
        statusText,
        responseData,
      });

      return false;
    }
  }

  async getValidAccessToken(): Promise<string | null> {
    const isValid = await this.validateAccessToken();
    if (isValid) {
      return this.config.accessToken;
    }

    this.logger.error(
      'Upstox access token is invalid or expired. Please provide a valid UPSTOX_ACCESS_TOKEN and restart the service.',
    );
    return null;
  }

  async getAuthorizedMarketFeedUrl(accessToken: string): Promise<string> {
    if (this.config.feedUrl) {
      this.logger.log('Using configured Upstox feed URL from UPSTOX_FEED_URL');
      return this.config.feedUrl;
    }

    const authorizeUrl = this.config.feedAuthorizeUrl || DEFAULT_UPSTOX_FEED_AUTHORIZE_URL;
    this.logger.log(`Requesting authorized feed URL from Upstox via ${authorizeUrl}`);

    try {
      const response = await axios.get(authorizeUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
        timeout: 10000,
      });

      const authorizedUrl = response.data?.data?.authorized_redirect_uri;
      if (!authorizedUrl) {
        this.logger.error('Upstox feed authorization response did not include authorized_redirect_uri');
        this.logger.debug({ responseData: response.data });
        throw new Error('Missing authorized_redirect_uri from Upstox feed authorization response');
      }

      this.logger.log('Received authorized Upstox feed URL');
      return authorizedUrl;
    } catch (error: any) {
      this.logger.error('Failed to authorize Upstox market feed', error?.message ?? error);
      this.logger.debug({
        status: error?.response?.status,
        statusText: error?.response?.statusText,
        responseData: error?.response?.data,
      });
      throw error;
    }
  }
}
