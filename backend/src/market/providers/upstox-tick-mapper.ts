import { MarketTickDto } from '../../common/dtos/market.dto';

export class UpstoxTickMapper {
  static mapFeedToMarketTick(payload: any, symbol: string): MarketTickDto | null {
    if (!payload) {
      return null;
    }

    if (payload.type === 'market_info' || payload.type === 'initial_feed') {
      return null;
    }

    const feedResponse = payload;
    const feeds = feedResponse.feeds ?? feedResponse.data?.feeds ?? null;

    if (feeds && typeof feeds === 'object') {
      const instrumentKey = Object.keys(feeds)[0];
      const feed = feeds[instrumentKey];
      if (!feed) {
        return null;
      }

      const feedContent =
        feed.ltpc ??
        feed.fullFeed?.marketFF?.ltpc ??
        feed.fullFeed?.indexFF?.ltpc ??
        feed.firstLevelWithGreeks?.ltpc;

      if (!feedContent) {
        return null;
      }

      const price = Number(feedContent.ltp ?? 0);
      const volume = Number(feedContent.ltq ?? 0);
      const bid = Number(feedContent.bidP ?? feedContent.bid ?? 0);
      const ask = Number(feedContent.askP ?? feedContent.ask ?? 0);

      if (!Number.isFinite(price) || price <= 0) {
        return null;
      }

      return {
        symbol: symbol === 'UNKNOWN' ? instrumentKey : symbol,
        price,
        volume,
        timestamp: Date.now(),
        bid: Number.isFinite(bid) ? bid : undefined,
        ask: Number.isFinite(ask) ? ask : undefined,
      };
    }

    const marketData = payload.marketData ?? payload.data ?? payload;
    const quote = Array.isArray(marketData) ? marketData[0] : marketData;

    if (!quote || typeof quote !== 'object') {
      return null;
    }

    const price = Number(quote.ltp ?? quote.last_price ?? quote.price ?? 0);
    const volume = Number(quote.volume ?? quote.vol ?? 0);
    const bid = Number(quote.bid ?? quote.best_bid ?? 0);
    const ask = Number(quote.ask ?? quote.best_ask ?? 0);

    if (!Number.isFinite(price) || price <= 0) {
      return null;
    }

    return {
      symbol,
      price,
      volume,
      timestamp: Date.now(),
      bid: Number.isFinite(bid) ? bid : undefined,
      ask: Number.isFinite(ask) ? ask : undefined,
    };
  }
}
