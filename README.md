# Trading Strategy Simulation Application

A production-ready paper trading application that validates a single paired trading strategy using AI-powered market analysis.

## Features

- **One Paired Trading Strategy**: Simultaneously creates BUY and SELL trades with identical entry prices
- **AI-Powered Analysis**: Uses OpenAI to analyze market conditions every 15 minutes
- **Live Market Data**: Real-time price feeds from Upstox WebSocket
- **Technical Indicators**: Calculates EMA20, EMA50, RSI14, ATR14, MACD, ADX14, VWAP, and more
- **Trade Monitoring**: Automatically closes trades when stop loss or target is hit
- **Historical Data**: Stores all trades, AI analyses, and market snapshots for reporting
- **REST API**: Complete backend API for all operations
- **React Dashboard**: Real-time monitoring interface with charts and statistics

## Technology Stack

### Backend
- **NestJS**: Progressive Node.js framework with TypeScript
- **MongoDB**: Document database for all data storage
- **Mongoose**: ODM for MongoDB
- **OpenAI API**: Market condition analysis
- **Upstox**: Market data provider

### Frontend
- **React 18**: UI framework
- **Vite**: Next-generation build tool
- **Material UI**: Component library
- **React Query**: Server state management
- **Recharts**: Chart library
- **Axios**: HTTP client

## Project Structure

```
project/
├── backend/
│   ├── src/
│   │   ├── main.ts                 # Application entry point
│   │   ├── app.module.ts           # Root module
│   │   ├── market/                 # Market data module
│   │   ├── candle/                 # Candle building module
│   │   ├── indicator/              # Technical indicators module
│   │   ├── ai-analysis/            # OpenAI integration module
│   │   ├── simulation/             # Trade simulation module
│   │   ├── trade-monitor/          # Active trade monitoring
│   │   ├── analysis/               # Analysis orchestrator
│   │   ├── dashboard/              # Dashboard API
│   │   ├── settings/               # Settings management
│   │   └── report/                 # Reports generation
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── main.tsx                # React entry point
│   │   ├── App.tsx                 # Root component
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx       # Main dashboard
│   │   │   ├── Settings.tsx        # Settings page
│   │   │   └── Reports.tsx         # Reports page
│   │   ├── services/
│   │   │   └── api.ts              # API client
│   │   └── index.css               # Global styles
│   └── package.json
└── README.md
```

## Setup Instructions

### Prerequisites

- Node.js 18+
- MongoDB running locally (or configured URI)
- Upstox API credentials
- OpenAI API key

### Backend Setup

1. Navigate to backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install
```

3. Create `.env` file with configuration:
```bash
cp .env.example .env
```

4. Configure environment variables in `.env`:
```env
MONGO_URI=mongodb://localhost:27017/trading-simulator
UPSTOX_API_KEY=your_key
UPSTOX_API_SECRET=your_secret
UPSTOX_ACCESS_TOKEN=your_token
OPENAI_API_KEY=your_key
OPENAI_MODEL=gpt-4o-mini
OPENAI_MAX_RETRIES=2
OPENAI_TIMEOUT_MS=20000
PORT=3000
DEFAULT_STOCK_SYMBOL=NSE_EQ|INE848E01016
DEFAULT_STOCK_QUANTITY=1
UPSTOX_MARKET_FEED_MODE=ltpc
UPSTOX_INTRADAY_CANDLE_UNIT=minutes
UPSTOX_INTRADAY_CANDLE_INTERVAL=1
BUY_SL_PERCENT=1
BUY_TARGET_PERCENT=3
SELL_SL_PERCENT=1
SELL_TARGET_PERCENT=3
AI_ANALYSIS_INTERVAL_MINUTES=15
```

5. Start backend (development):
```bash
npm run start:dev
```

Backend runs on `http://localhost:3000`

### Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Start frontend (development):
```bash
npm run dev
```

Frontend runs on `http://localhost:5173`

## API Endpoints

### Market
- `GET /market/status` - Get market connection status
- `GET /market/current-symbol` - Get current trading symbol
- `POST /market/switch-symbol/:symbol` - Switch trading instrument key
- `GET /market/historical-candles/:symbol` - Fetch historical candles
- `GET /market/ticks/:symbol` - Get latest market ticks

### Analysis
- `GET /analysis/status` - Get analysis status
- `POST /analysis/start` - Start AI analysis
- `POST /analysis/stop` - Stop AI analysis
- `GET /analysis/is-running` - Check if analysis is running

### Dashboard
- `GET /dashboard` - Get dashboard data
- `GET /dashboard/trade-history/:symbol` - Get trade history
- `GET /dashboard/ai-history/:symbol` - Get AI analysis history
- `GET /dashboard/daily-report/:symbol` - Get daily summary

### Settings
- `GET /settings` - Get application settings
- `PUT /settings` - Update application settings

### Reports
- `GET /reports/trade-history/:symbol` - Trade history report
- `GET /reports/ai-analysis/:symbol` - AI analysis report
- `GET /reports/daily-summary/:symbol` - Daily summary report
- `GET /reports/trade-history/:symbol/export/json` - Export trades as JSON
- `GET /reports/trade-history/:symbol/export/csv` - Export trades as CSV

## Application Flow

1. **Application Start**: Connects to MongoDB and Upstox WebSocket
2. **User Interface**: Select stock and configure trade parameters
3. **Analysis Loop**: Every 15 minutes, AI analyzes market conditions
4. **Decision**: If conditions favorable (AI says YES):
   - Create BUY trade (SL 1%, Target 3%)
   - Create SELL trade (SL 1%, Target 3%)
   - Both at same entry price and timestamp
5. **Trade Monitoring**: Monitor both trades for SL/Target hits
6. **Trade Closure**: Close individual trades when conditions met
7. **Resume Analysis**: Once both trades close, resume scanning

## Key Components

### AnalysisOrchestrator
Central component that coordinates:
- Market data collection
- Indicator calculation
- AI analysis requests
- Trade creation
- Trade monitoring

### SimulationService
Manages trade pair lifecycle:
- Create paired trades (BUY + SELL)
- Update trade prices
- Close trades with P&L calculation
- Calculate statistics

### IndicatorService
Calculates technical indicators:
- EMA20, EMA50
- RSI14, ATR14
- MACD, ADX14
- VWAP
- Volume and candle statistics

### AIAnalysisService
Integrates with OpenAI:
- Prepares structured market summary
- Sends analysis requests
- Validates and parses responses
- Stores analysis history

## Important Rules

1. **Single Strategy**: Only ONE trading strategy (paired BUY/SELL)
2. **One Active Pair**: Only ONE trade pair can exist at a time
3. **No AI Searching While Trading**: AI doesn't look for new opportunities while a pair is active
4. **Paper Trading Only**: Never sends actual orders to Upstox
5. **Immediate Stop on YES**: Analysis stops immediately when AI says YES
6. **Continuous Monitoring**: While trading, continuously monitors SL/Target conditions

## Deployment Considerations

- Configure MongoDB connection for production
- Set proper Upstox and OpenAI API credentials
- Enable CORS appropriately for frontend domain
- Consider rate limiting for API endpoints
- Implement proper logging and monitoring
- Use environment-specific configurations

## Troubleshooting

### Backend Connection Issues
- Verify MongoDB is running: `mongod --version`
- Check API credentials in `.env`
- Review server logs for error messages

### Market Data Not Updating
- Verify Upstox API token is valid
- Check WebSocket connection in browser developer tools
- Ensure market is open during trading hours

### AI Analysis Failures
- Verify OpenAI API key is valid
- Check API quota usage
- Review error messages in logs

## Development

### Build Backend
```bash
cd backend && npm run build
```

### Build Frontend
```bash
cd frontend && npm run build
```

### Run Tests
```bash
npm run test
```

## License

Proprietary - All rights reserved

## Support

For issues or questions, please refer to the documentation or contact the development team.
