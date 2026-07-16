# API Documentation

## Base URL
```
http://localhost:3001
```

## Health Check

### Get Health Status
```http
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-06-30T10:00:00.000Z"
}
```

---

## Market Endpoints

### Get Market Status
```http
GET /market/status
```

**Response:**
```json
{
  "connected": true,
  "symbol": "NSE_EQ|INE848E01016"
}
```

### Get Current Symbol
```http
GET /market/current-symbol
```

**Response:**
```json
{
  "symbol": "NSE_EQ|INE848E01016"
}
```

### Switch Symbol
```http
POST /market/switch-symbol/:symbol
```

**Parameters:**
- `symbol` (path): Upstox instrument key (e.g., "NSE_EQ|INE848E01016")

**Response:**
```json
{
  "message": "Switched to NSE_EQ|INE848E01016"
}
```

### Get Historical Candles
```http
GET /market/historical-candles/:symbol
```

**Parameters:**
- `symbol` (path): Upstox instrument key

**Response:**
```json
[
  {
    "symbol": "NSE_EQ|INE848E01016",
    "timestamp": 1719734400000,
    "open": 520.50,
    "high": 521.00,
    "low": 520.00,
    "close": 520.75,
    "volume": 10000
  }
]
```

### Get Latest Ticks
```http
GET /market/ticks/:symbol
```

**Parameters:**
- `symbol` (path): Upstox instrument key
- `limit` (query, optional): Maximum results (default: 100)

**Response:**
```json
[
  {
    "symbol": "NSE_EQ|INE848E01016",
    "price": 520.75,
    "volume": 1000,
    "bid": 520.50,
    "ask": 520.80,
    "timestamp": "2024-06-30T10:00:00.000Z"
  }
]
```

---

## Analysis Endpoints

### Get Analysis Status
```http
GET /analysis/status
```

**Response:**
```json
{
  "isAnalyzing": true,
  "isMonitoring": true,
  "hasActiveTradePair": false,
  "activeTradePair": null,
  "latestAnalysis": {
    "decision": "NO",
    "confidence": 65,
    "trendStrength": 70,
    "whipsawProbability": 45,
    "reason": "Market showing mixed signals"
  },
  "timeUntilNextAnalysis": 300000
}
```

### Start Analysis
```http
POST /analysis/start
```

**Response:**
```json
{
  "message": "Analysis started"
}
```

### Stop Analysis
```http
POST /analysis/stop
```

**Response:**
```json
{
  "message": "Analysis stopped"
}
```

### Check If Analysis Running
```http
GET /analysis/is-running
```

**Response:**
```json
{
  "isRunning": true
}
```

---

## Dashboard Endpoints

### Get Dashboard Data
```http
GET /dashboard
```

**Response:**
```json
{
  "symbol": "NSE_EQ|INE848E01016",
  "currentPrice": 520.75,
  "candles": [
    {
      "symbol": "NSE_EQ|INE848E01016",
      "timestamp": 1719734400000,
      "open": 520.50,
      "high": 521.00,
      "low": 520.00,
      "close": 520.75,
      "volume": 10000
    }
  ],
  "indicators": {
    "symbol": "NSE_EQ|INE848E01016",
    "timestamp": "2024-06-30T10:00:00.000Z",
    "price": 520.75,
    "ema20": 520.60,
    "ema50": 519.80,
    "rsi14": 65.5,
    "atr14": 1.25,
    "macd": 0.0045,
    "macdSignal": 0.0042,
    "macdHistogram": 0.0003,
    "adx14": 45.2,
    "vwap": 520.50,
    "averageVolume": 850000,
    "averageCandleSize": 0.75,
    "upperWickPercent": 35.5,
    "lowerWickPercent": 32.1
  },
  "latestAnalysis": {
    "decision": "YES",
    "confidence": 85,
    "trendStrength": 78,
    "whipsawProbability": 25,
    "reason": "Strong uptrend with low volatility"
  },
  "activeTradePair": {
    "id": "PAIR_1719734400000",
    "symbol": "NSE_EQ|INE848E01016",
    "status": "ACTIVE",
    "buyTrade": {
      "id": "BUY_1719734400000",
      "type": "BUY",
      "entryPrice": 520.75,
      "quantity": 1,
      "entryTime": "2024-06-30T10:00:00.000Z",
      "stopLossPrice": 515.54,
      "targetPrice": 536.57,
      "status": "ACTIVE"
    },
    "sellTrade": {
      "id": "SELL_1719734400000",
      "type": "SELL",
      "entryPrice": 520.75,
      "quantity": 1,
      "entryTime": "2024-06-30T10:00:00.000Z",
      "stopLossPrice": 525.96,
      "targetPrice": 504.93,
      "status": "ACTIVE"
    },
    "pairEntryTime": "2024-06-30T10:00:00.000Z"
  },
  "analysisStatus": {
    "isRunning": true,
    "isMonitoring": true,
    "hasActiveTrade": true,
    "timeUntilNextAnalysis": 300000
  },
  "statistics": {
    "totalPairs": 5,
    "winningPairs": 3,
    "losingPairs": 2,
    "winRate": "60.00",
    "totalProfitLoss": "150.50",
    "averageHoldingTime": 45
  }
}
```

### Get Trade History
```http
GET /dashboard/trade-history/:symbol
```

**Parameters:**
- `symbol` (path): Trading symbol

### Get AI Analysis History
```http
GET /dashboard/ai-history/:symbol
```

**Parameters:**
- `symbol` (path): Trading symbol

### Get Daily Report
```http
GET /dashboard/daily-report/:symbol
```

**Parameters:**
- `symbol` (path): Trading symbol

---

## Settings Endpoints

### Get Settings
```http
GET /settings
```

**Response:**
```json
{
  "selectedStock": "NSE_EQ|INE848E01016",
  "quantity": 1,
  "buySLPercent": 1,
  "buyTargetPercent": 3,
  "sellSLPercent": 1,
  "sellTargetPercent": 3,
  "aiAnalysisIntervalMinutes": 15
}
```

### Update Settings
```http
PUT /settings
```

**Request Body:**
```json
{
  "selectedStock": "NSE_EQ|INE009A01021",
  "quantity": 2,
  "buySLPercent": 1.5,
  "buyTargetPercent": 3.5,
  "sellSLPercent": 1.5,
  "sellTargetPercent": 3.5,
  "aiAnalysisIntervalMinutes": 20
}
```

**Response:**
```json
{
  "selectedStock": "NSE_EQ|INE009A01021",
  "quantity": 2,
  "buySLPercent": 1.5,
  "buyTargetPercent": 3.5,
  "sellSLPercent": 1.5,
  "sellTargetPercent": 3.5,
  "aiAnalysisIntervalMinutes": 20
}
```

---

## Report Endpoints

### Get Trade History Report
```http
GET /reports/trade-history/:symbol
```

**Response:**
```json
{
  "symbol": "NSE_EQ|INE848E01016",
  "totalTrades": 5,
  "trades": [
    {
      "id": "PAIR_1719734400000",
      "entryTime": "2024-06-30T10:00:00.000Z",
      "exitTime": "2024-06-30T10:45:00.000Z",
      "holdingTimeMinutes": 45,
      "buyTrade": {
        "type": "BUY",
        "entryPrice": 520.75,
        "quantity": 1,
        "exitPrice": 535.00,
        "profitLoss": 14.25,
        "profitLossPercent": 2.74,
        "closeReason": "TARGET_HIT"
      },
      "sellTrade": {
        "type": "SELL",
        "entryPrice": 520.75,
        "quantity": 1,
        "exitPrice": 505.00,
        "profitLoss": 15.75,
        "profitLossPercent": 3.02,
        "closeReason": "TARGET_HIT"
      },
      "totalProfitLoss": 30.00,
      "totalProfitLossPercent": 2.88
    }
  ]
}
```

### Get AI Analysis Report
```http
GET /reports/ai-analysis/:symbol
```

**Response:**
```json
{
  "symbol": "NSE_EQ|INE848E01016",
  "totalAnalyses": 10,
  "decisions": {
    "yes": 3,
    "no": 7,
    "yesPercent": "30.00"
  },
  "averageConfidence": "72.50",
  "analyses": [
    {
      "timestamp": "2024-06-30T10:00:00.000Z",
      "decision": "YES",
      "confidence": 85,
      "trendStrength": 78,
      "whipsawProbability": 25,
      "reason": "Strong uptrend with low volatility"
    }
  ]
}
```

### Get Daily Summary
```http
GET /reports/daily-summary/:symbol
```

**Response:**
```json
{
  "date": "2024-06-30",
  "symbol": "NSE_EQ|INE848E01016",
  "totalTrades": 5,
  "winningTrades": 3,
  "losingTrades": 2,
  "winRate": "60.00",
  "netProfit": "150.50",
  "averageHoldingTime": 45,
  "trades": []
}
```

### Export Trade History (JSON)
```http
GET /reports/trade-history/:symbol/export/json
```

**Response:** JSON file download

### Export Trade History (CSV)
```http
GET /reports/trade-history/:symbol/export/csv
```

**Response:** CSV file download

---

## Error Handling

All endpoints return standard HTTP status codes:

- `200 OK` - Request successful
- `400 Bad Request` - Invalid parameters
- `404 Not Found` - Resource not found
- `500 Internal Server Error` - Server error

Error response format:
```json
{
  "statusCode": 400,
  "message": "Invalid symbol provided",
  "error": "Bad Request"
}
```

---

## Rate Limiting

No rate limiting is currently implemented. For production deployment, consider implementing:
- Per-IP rate limiting
- Per-API-key rate limiting
- Endpoint-specific rate limits

---

## Authentication

Currently, no authentication is implemented. For production, add:
- JWT token-based authentication
- API key authentication
- OAuth2 integration

---

## WebSocket (Future Enhancement)

Real-time market data updates via WebSocket:
```javascript
const ws = new WebSocket('ws://localhost:3001/market/ticks');
ws.onmessage = (event) => {
  console.log('New tick:', JSON.parse(event.data));
};
```
