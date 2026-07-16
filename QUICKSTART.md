# Quick Start Guide

## 30-Minute Setup

### Prerequisites
- Node.js 18+ installed
- MongoDB running locally
- Upstox & OpenAI API keys ready

### 1. Clone & Setup (5 minutes)

```bash
# Navigate to project
cd backend

# Copy environment template
cp .env.example .env

# Edit .env with your credentials
nano .env
# Add:
# - UPSTOX_API_KEY
# - UPSTOX_API_SECRET  
# - UPSTOX_ACCESS_TOKEN
# - OPENAI_API_KEY
```

### 2. Start Backend (3 minutes)

```bash
# In backend directory
npm install
npm run start:dev
```

Wait for these messages:
```
Mongoose connected to MongoDB
Upstox connected successfully
Trading Strategy Simulator started on port 3000
```

### 3. Start Frontend (3 minutes)

```bash
# In new terminal, navigate to frontend directory
cd frontend
npm install
npm run dev
```

Frontend starts on `http://localhost:5173`

### 4. Verify Installation (2 minutes)

```bash
# Test backend health
curl http://localhost:3001/health

# Should return:
# {"status":"ok","timestamp":"..."}
```

### 5. Configure & Start (2 minutes)

1. Open http://localhost:5173 in browser
2. Go to Settings
3. Configure trade parameters (or use defaults)
4. Return to Dashboard
5. Click "Start Analysis"

**Done!** Application is now running.

---

## What to Expect

### Dashboard
- **Live Price Chart**: Updates every second
- **Market Indicators**: EMA20, EMA50, RSI, ATR, MACD, ADX
- **AI Status**: Shows when next analysis will occur
- **Active Trades**: Displays if a trade pair is currently running

### Start Analysis
When you click "Start Analysis":
1. Application begins monitoring market
2. Every 15 minutes, AI analyzes conditions
3. If AI says YES → Trade pair is created
4. BUY and SELL trades monitored until both close
5. P&L calculated automatically
6. Resume scanning for next opportunity

### Trade Pair Details
Each trade has:
- **Entry Price**: Same for BUY and SELL
- **Quantity**: Configurable (default: 1)
- **Stop Loss**: 1% from entry (configurable)
- **Target**: 3% from entry (configurable)
- **Status**: Active or Closed with P&L

---

## File Structure (Key Files)

### Backend Entry Points
```
backend/src/
├── main.ts                          # Start here
├── app.module.ts                    # Module imports
├── analysis/analysis.orchestrator   # Main coordinator
├── market/market.service            # Market data
├── candle/candle.service            # Candle building
├── indicator/indicator.service      # Indicators
├── ai-analysis/ai-analysis.service  # OpenAI
├── simulation/simulation.service    # Trade creation
└── trade-monitor/...                # Trade monitoring
```

### Frontend Entry Points
```
frontend/src/
├── main.tsx                         # Start here
├── App.tsx                          # Root component
├── pages/
│   ├── Dashboard.tsx               # Main UI
│   ├── Settings.tsx                # Configuration
│   └── Reports.tsx                 # History & reports
└── services/api.ts                 # API client
```

---

## Key Endpoints to Test

### Check Application Status
```bash
curl http://localhost:3001/analysis/status
```

### Start Analysis
```bash
curl -X POST http://localhost:3001/analysis/start
```

### Get Dashboard Data
```bash
curl http://localhost:3001/dashboard
```

### View Current Settings
```bash
curl http://localhost:3000/settings
```

### Update Settings
```bash
curl -X PUT http://localhost:3000/settings \
  -H "Content-Type: application/json" \
  -d '{
      "selectedStock": "NSE_EQ|INE009A01021",
    "quantity": 2,
    "buySLPercent": 1.5,
    "buyTargetPercent": 3.5,
    "sellSLPercent": 1.5,
    "sellTargetPercent": 3.5,
    "aiAnalysisIntervalMinutes": 15
  }'
```

---

## Common Customizations

### Change Trading Symbol
Settings page → "Selected Stock Symbol" → Save

### Adjust Trade Parameters
Settings page → "BUY Trade Settings" / "SELL Trade Settings"
- Stop Loss % (how much to risk)
- Target % (profit target)

### Change Analysis Frequency
Settings page → "AI Analysis Settings" → "Analysis Interval (minutes)"

### Export Trade Data
Reports page → "Export JSON" or "Export CSV"

---

## Troubleshooting

### "Cannot connect to MongoDB"
```bash
# Check MongoDB is running
mongosh
# If not running:
brew services start mongodb-community  # macOS
sudo systemctl start mongodb           # Linux
```

### "UPSTOX_API_KEY is required"
Check `.env` file has:
- UPSTOX_API_KEY
- UPSTOX_API_SECRET
- UPSTOX_ACCESS_TOKEN

### "Port 3000 already in use"
```bash
# Change port in .env
PORT=3001 npm run start:dev
```

### "OpenAI API error"
Verify:
- API key is valid
- Account has available credits
- Not hitting rate limits

---

## Next Steps

1. **Understand the Strategy**
   - Read ARCHITECTURE.md for detailed design
   - Understand trade pair mechanics

2. **Monitor Your First Trade**
   - Start analysis
   - Watch dashboard for AI decision
   - Observe trade execution
   - Check P&L results

3. **Analyze Results**
   - Go to Reports page
   - View trade history
   - Check AI decision accuracy
   - Export data for analysis

4. **Optimize Settings**
   - Adjust trade parameters in Settings
   - Try different symbols
   - Change analysis interval
   - Monitor win rate

5. **Production Deployment**
   - Read SETUP.md for detailed instructions
   - Configure MongoDB Atlas or similar
   - Deploy backend (Heroku, AWS, GCP)
   - Deploy frontend (Vercel, Netlify)
   - Enable authentication and rate limiting

---

## Important Notes

⚠️ **This is PAPER TRADING ONLY**
- No real orders are sent to Upstox
- All trades are simulated
- No real money is at risk
- For testing and validation only

📊 **AI Analysis**
- OpenAI evaluates market conditions
- Returns: Decision (YES/NO), Confidence, Trend Strength, Whipsaw Probability
- Checks every 15 minutes (configurable)
- Runs only when no trade pair is active

🔄 **Trade Pair Rules**
- Only one pair can be active at a time
- Both trades created with same entry price
- Quantities must match
- Monitored until both close

---

## Support Resources

- **API Docs**: See API.md
- **Architecture**: See ARCHITECTURE.md
- **Full Setup**: See SETUP.md
- **Code Comments**: Read inline documentation

---

Happy Trading! 🚀
