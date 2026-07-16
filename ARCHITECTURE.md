# Architecture Documentation

## System Overview

The Trading Strategy Simulator is a **paper trading** application that validates a single paired trading strategy using AI-powered market analysis. The system is divided into three main layers:

1. **Backend API** (NestJS) - Server logic and data processing
2. **Database** (MongoDB) - Data persistence
3. **Frontend** (React) - User interface

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     React Frontend                           │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Dashboard  │  Settings  │  Reports                  │   │
│  └──────────────────────────────────────────────────────┘   │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTP/REST
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    NestJS Backend                            │
│  ┌──────────────────────────────────────────────────────┐   │
│  │           AnalysisOrchestrator                       │   │
│  │  ┌────────────────────────────────────────────────┐  │   │
│  │  │ Coordinates all analysis and trading operations│  │   │
│  │  └────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────┘   │
│                      ▲                                       │
│  ┌─────────┬─────────┼─────────┬─────────┬─────────┐       │
│  │         │         │         │         │         │       │
│  ▼         ▼         ▼         ▼         ▼         ▼       │
│ Market   Candle  Indicator   AI       Simulation Trade     │
│ Service  Service Service    Service    Service   Monitor   │
│          │         │         │         │         Service   │
│          └─────────┴─────────┴─────────┴─────────┘        │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
              ┌──────────────────────────┐
              │  MongoDB Database        │
              │  ┌──────────────────┐   │
              │  │ Collections      │   │
              │  │ - marketTicks    │   │
              │  │ - candles        │   │
              │  │ - indicators     │   │
              │  │ - aiAnalyses     │   │
              │  │ - tradePairs     │   │
              │  │ - settings       │   │
              │  └──────────────────┘   │
              └──────────────────────────┘
```

## Core Modules

### 1. Market Module
**Purpose:** Connect to real market data and manage symbol subscription

**Components:**
- `UpstoxMarketDataProvider` - Implements WebSocket connection to Upstox
- `MarketService` - Manages market connections and data storage
- `MarketController` - REST endpoints for market data

**Data Flow:**
```
Upstox WebSocket
      ▼
UpstoxMarketDataProvider
      ▼
MarketService (stores ticks in DB)
      ▼
AnalysisOrchestrator (feeds to candle builder)
```

### 2. Candle Module
**Purpose:** Convert live ticks into 1-minute OHLC candles

**Components:**
- `CandleService` - Builds candles from tick data
- `Candle Schema` - MongoDB model

**Algorithm:**
1. Group ticks by minute (timestamps rounded down to nearest minute)
2. For each minute:
   - Open = first tick price
   - High = maximum price in minute
   - Low = minimum price in minute
   - Close = last tick price
   - Volume = sum of volumes
3. Store completed candles in database

### 3. Indicator Module
**Purpose:** Calculate technical indicators for market analysis

**Indicators Calculated:**
- **EMA20** - Exponential Moving Average (20 periods)
- **EMA50** - Exponential Moving Average (50 periods)
- **RSI14** - Relative Strength Index (14 periods)
- **ATR14** - Average True Range (14 periods)
- **MACD** - Moving Average Convergence Divergence
- **ADX14** - Average Directional Index (14 periods)
- **VWAP** - Volume Weighted Average Price
- **Volume Statistics** - Average volume and candle size
- **Wick Analysis** - Upper and lower wick percentages

**Storage:** Snapshots stored every 15 minutes with market summary

### 4. AI Analysis Module
**Purpose:** Use OpenAI to analyze market conditions

**Flow:**
```
Every 15 minutes (only if no active trade pair):
    ▼
Gather last 100 candles
    ▼
Calculate all indicators
    ▼
Build market summary JSON
    ▼
Send to OpenAI with prompt
    ▼
OpenAI returns decision JSON
    ▼
Validate and parse response
    ▼
Store in database
    ▼
If decision == YES → Create trade pair
```

**OpenAI Prompt:**
- Analyzes paired trading strategy feasibility
- Considers EMA20/50 crossovers
- Evaluates RSI, ATR, MACD, ADX
- Assesses whipsaw probability
- Returns: decision, confidence, trend strength, whipsaw probability, reason

### 5. Simulation Module
**Purpose:** Create and manage trade pairs

**Trade Pair Structure:**
```
{
  id: "PAIR_1719734400000",
   symbol: "NSE_EQ|INE848E01016",
  status: "ACTIVE" | "CLOSED",
  
  buyTrade: {
    type: "BUY",
    entryPrice: 520.75,
    quantity: 1,
    stopLossPrice: 515.54,  // 1% below entry
    targetPrice: 536.57,     // 3% above entry
    status: "ACTIVE" | "CLOSED",
    exitPrice?: number,
    exitTime?: Date,
    profitLoss?: number
  },
  
  sellTrade: {
    type: "SELL",
    entryPrice: 520.75,
    quantity: 1,
    stopLossPrice: 525.96,  // 1% above entry
    targetPrice: 504.93,     // 3% below entry
    status: "ACTIVE" | "CLOSED",
    exitPrice?: number,
    exitTime?: Date,
    profitLoss?: number
  },
  
  pairEntryTime: Date,
  pairExitTime?: Date,
  totalProfitLoss?: number,
  holdingTimeMinutes?: number,
  marketSnapshot: Object,
  indicatorSnapshot: Object,
  aiAnalysis: Object
}
```

**Rules:**
- Only ONE trade pair can be active at a time
- Both trades created simultaneously with same entry price
- Quantities and entry prices must match
- Embedded snapshots for complete trade context

### 6. Trade Monitor Module
**Purpose:** Continuously monitor active trades for SL/Target conditions

**Monitoring Logic:**
```
For each incoming tick:
    ▼
Is there an active trade pair?
    ├─ NO → skip
    ├─ YES → check BUY trade
            │
            ├─ Current Price ≤ Buy SL? → Close with SL_HIT
            ├─ Current Price ≥ Buy Target? → Close with TARGET_HIT
            └─ Continue monitoring
            
    └─ Check SELL trade
        ├─ Current Price ≥ Sell SL? → Close with SL_HIT
        ├─ Current Price ≤ Sell Target? → Close with TARGET_HIT
        └─ Continue monitoring

If both trades closed → Resume AI analysis
```

### 7. Analysis Orchestrator
**Purpose:** Central coordinator of entire application logic

**Main Loop:**
```
INITIALIZATION:
├─ Connect to MongoDB
├─ Connect to Upstox
├─ Start tick processor
└─ Set up analysis loop

TICK PROCESSING (every 100ms):
├─ Process pending ticks
├─ Build candles
└─ Monitor active trades (if any)

ANALYSIS LOOP (every check interval):
├─ Check if time for analysis
├─ Check if trade pair is active
│  └─ If active, skip analysis
├─ If not trading:
│  ├─ Get last 100 candles
│  ├─ Calculate indicators
│  ├─ Send to OpenAI
│  ├─ Parse response
│  └─ If YES → Create trade pair
└─ Wait for next interval
```

### 8. Dashboard Module
**Purpose:** Provide real-time data to frontend

**Data Aggregation:**
- Current price
- Last 50 candles
- Latest indicators
- Latest AI analysis
- Active trade pair status
- Trading statistics

### 9. Settings Module
**Purpose:** Manage application configuration

**Configurable Parameters:**
- Selected stock symbol
- Trade quantity
- BUY SL % and Target %
- SELL SL % and Target %
- AI analysis interval (minutes)

### 10. Report Module
**Purpose:** Generate reports and export data

**Reports:**
- Trade history with P&L
- AI analysis history
- Daily summaries
- Export to JSON/CSV

## Data Models

### MarketTick
```typescript
{
  symbol: string;
  price: number;
  volume: number;
  bid?: number;
  ask?: number;
  timestamp: Date;
}
```

### Candle
```typescript
{
  symbol: string;
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
```

### IndicatorSnapshot
```typescript
{
  symbol: string;
  timestamp: Date;
  price: number;
  ema20: number;
  ema50: number;
  rsi14: number;
  atr14: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
  adx14: number;
  vwap: number;
  averageVolume: number;
  averageCandleSize: number;
  upperWickPercent: number;
  lowerWickPercent: number;
}
```

### AIAnalysis
```typescript
{
  symbol: string;
  timestamp: Date;
  decision: "YES" | "NO";
  confidence: number;
  trendStrength: number;
  whipsawProbability: number;
  reason: string;
  marketSummary: object;
  openAIResponse: string;
}
```

### TradePair
```typescript
{
  pairId: string;
  symbol: string;
  status: "ACTIVE" | "CLOSED";
  buyTrade: Trade;
  sellTrade: Trade;
  pairEntryTime: Date;
  pairExitTime?: Date;
  totalProfitLoss?: number;
  totalProfitLossPercent?: number;
  holdingTimeMinutes?: number;
  marketSnapshot?: object;
  indicatorSnapshot?: object;
  aiAnalysis?: object;
}
```

## Design Patterns

### 1. Dependency Injection
- Used throughout NestJS modules
- Loosely coupled services
- Easy to test and mock

### 2. Repository Pattern
- Mongoose models act as repositories
- Database access abstraction
- Consistent data access

### 3. Service Layer Pattern
- Business logic in services
- Controllers handle HTTP
- Clear separation of concerns

### 4. Observer Pattern
- Market data provider callbacks
- Event-driven tick processing
- Real-time updates

### 5. State Machine
- Trade pair lifecycle management
- Defined states and transitions
- Prevents invalid operations

## Data Flow Example

### Trade Creation Flow
```
1. AI says YES
   ↓
2. AnalysisOrchestrator receives decision
   ↓
3. Get current market snapshot
   ↓
4. Get current indicator snapshot
   ↓
5. Create TradePair in SimulationService
   ↓
6. Store TradePair in MongoDB
   ↓
7. Start TradeMonitor
   ↓
8. TradeMonitor processes each tick
   ↓
9. Check SL/Target conditions
   ↓
10. If condition met, close individual trade
   ↓
11. If both trades closed, close pair
   ↓
12. Resume AI analysis
```

## Error Handling

**Strategy:**
- Graceful degradation
- Reconnection mechanisms
- Comprehensive logging
- Error callbacks for frontend

**Key Error Scenarios:**
1. Market connection lost → Auto-reconnect
2. AI API failure → Retry after delay
3. Database failure → Log and continue
4. Invalid market data → Validate and skip

## Performance Considerations

### Tick Processing
- Asynchronous batch processing
- 100ms processing intervals
- Non-blocking database writes

### Candle Building
- In-memory buffer for current candle
- Batch writes to database
- Index on symbol + timestamp

### Indicator Calculation
- Cached for 15-minute intervals
- Only recalculated when needed
- Efficient rolling window calculations

### Database
- Indexes on frequently queried fields
- Compound indexes for time-series queries
- Automatic aggregation for reports

## Security Considerations

**Current (Development):**
- No authentication
- No input validation (assumes trusted input)
- Credentials in .env file

**Production Recommendations:**
- Implement JWT authentication
- Input validation and sanitization
- Rate limiting
- HTTPS only
- Secure credential management (vault)
- CORS whitelist
- API key rotation
- Audit logging

## Scalability

**Current Design:**
- Single instance architecture
- In-memory trade pair state
- MongoDB for persistence

**Future Enhancements:**
- Distributed trade monitoring
- Message queue for tick processing
- Redis for caching and state
- Horizontal scaling with load balancer
- Microservices separation

## Testing Strategy

**Unit Tests:**
- Service methods
- Indicator calculations
- Trade P&L calculations

**Integration Tests:**
- API endpoints
- Database operations
- Market data flow

**E2E Tests:**
- Complete trade flow
- Dashboard functionality
- Report generation

## Deployment

**Development:**
- Local MongoDB
- Vite dev server
- NestJS watch mode

**Production:**
- Managed MongoDB
- Docker containers
- Kubernetes orchestration (optional)
- Environment-specific configs
- Monitoring and alerting
