/**
 * Market Hours Utility for Indian Stock Market (NSE/BSE)
 * Market Hours: 09:15 AM IST to 03:30 PM IST
 */

export class MarketHoursUtil {
  private static MARKET_CLOSE_HOUR = 15; // 3 PM
  private static MARKET_CLOSE_MINUTE = 30; // 30 minutes

  /**
   * Check if current time (IST) is past market close (3:30 PM IST)
   */
  static isMarketClosed(): boolean {
    const now = new Date();
    const istTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    
    const currentHour = istTime.getHours();
    const currentMinute = istTime.getMinutes();
    
    // Market closes at 15:30 (3:30 PM)
    if (currentHour > this.MARKET_CLOSE_HOUR) {
      return true;
    }
    if (currentHour === this.MARKET_CLOSE_HOUR && currentMinute >= this.MARKET_CLOSE_MINUTE) {
      return true;
    }
    
    return false;
  }

  /**
   * Check if a trade entry time is from a previous trading day
   * Returns true if the trade was opened on a different calendar day (IST)
   */
  static isTradeFromPreviousDay(tradeEntryTime: Date): boolean {
    const now = new Date();
    const istNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const istTradeTime = new Date(tradeEntryTime.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    
    const todayDateStr = istNow.toISOString().split('T')[0];
    const tradeDateStr = istTradeTime.toISOString().split('T')[0];
    
    return todayDateStr !== tradeDateStr;
  }

  /**
   * Get current time in IST
   */
  static getCurrentISTTime(): Date {
    const now = new Date();
    return new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  }
}
