import { MarketTickDto } from '../../common/dtos/market.dto';

export class UpstoxTickMapper {
  static mapFeedToMarketTicks(payload: any): MarketTickDto[] {
    const feeds = payload?.feeds ?? payload?.data?.feeds ?? null;
    if (!feeds || typeof feeds !== 'object') {
      return [];
    }

    return Object.keys(feeds)
      .map((instrumentKey) => this.mapFeedToMarketTick(
        { ...payload, feeds: { [instrumentKey]: feeds[instrumentKey] } },
        instrumentKey,
      ))
      .filter((tick): tick is MarketTickDto => Boolean(tick));
  }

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
      const firstQuote =
        feed.fullFeed?.marketFF?.marketLevel?.bidAskQuote?.[0] ??
        feed.firstLevelWithGreeks?.firstDepth;
      const bid = Number(firstQuote?.bidP ?? 0);
      const ask = Number(firstQuote?.askP ?? 0);
      const timestamp = Number(feedContent.ltt ?? feedResponse.currentTs ?? Date.now());

      if (!Number.isFinite(price) || price <= 0) {
        return null;
      }

      return {
        symbol: symbol === 'UNKNOWN' ? instrumentKey : symbol,
        price,
        volume,
        timestamp: Number.isFinite(timestamp) ? timestamp : Date.now(),
        bid: Number.isFinite(bid) && bid > 0 ? bid : undefined,
        ask: Number.isFinite(ask) && ask > 0 ? ask : undefined,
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
    const timestamp = Number(quote.ltt ?? quote.timestamp ?? payload.currentTs ?? Date.now());

    if (!Number.isFinite(price) || price <= 0) {
      return null;
    }

    return {
      symbol,
      price,
      volume,
      timestamp: Number.isFinite(timestamp) ? timestamp : Date.now(),
      bid: Number.isFinite(bid) && bid > 0 ? bid : undefined,
      ask: Number.isFinite(ask) && ask > 0 ? ask : undefined,
    };
  }
}
