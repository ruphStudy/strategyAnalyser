# Setup Guide

## Prerequisites

Before starting, ensure you have:
1. **Node.js 18+** - Download from https://nodejs.org/
2. **MongoDB** - Download from https://www.mongodb.com/try/download/community
3. **Upstox Account** - https://upstox.com/
4. **OpenAI API Key** - https://platform.openai.com/

## Step-by-Step Setup

### 1. MongoDB Setup

#### macOS (using Homebrew)
```bash
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```

#### Windows
Download and run the MongoDB installer from https://www.mongodb.com/

#### Linux (Ubuntu/Debian)
```bash
sudo apt-get install -y mongodb
sudo systemctl start mongodb
```

Verify MongoDB is running:
```bash
mongosh
```

### 2. Get API Credentials

#### Upstox API Credentials
1. Log in to your Upstox account
2. Go to Settings → API & WebSockets
3. Create a new app to get:
   - API Key
   - API Secret
   - Generate Access Token

#### OpenAI API Key
1. Go to https://platform.openai.com/account/api-keys
2. Create a new API key
3. Copy and save it securely

### 3. Clone and Setup Project

```bash
# Clone the repository
git clone <repository-url>
cd strategyAnalyser

# Create .env file in backend directory
cd backend
cp .env.example .env
```

### 4. Configure Backend .env

Edit `backend/.env` with your credentials:

```env
# MongoDB Connection
MONGO_URI=mongodb://localhost:27017/trading-simulator

# Upstox Credentials
UPSTOX_API_KEY=your_upstox_api_key
UPSTOX_API_SECRET=your_upstox_api_secret
UPSTOX_ACCESS_TOKEN=your_upstox_access_token

# OpenAI API Key
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4o-mini
OPENAI_MAX_RETRIES=2
OPENAI_TIMEOUT_MS=20000

# Server Configuration
PORT=3000
NODE_ENV=development

# Market Data Configuration
DEFAULT_STOCK_SYMBOL=NSE_EQ|INE848E01016
DEFAULT_STOCK_QUANTITY=1
UPSTOX_MARKET_FEED_MODE=ltpc
UPSTOX_INTRADAY_CANDLE_UNIT=minutes
UPSTOX_INTRADAY_CANDLE_INTERVAL=1

# Trade Parameters
BUY_SL_PERCENT=1
BUY_TARGET_PERCENT=3
SELL_SL_PERCENT=1
SELL_TARGET_PERCENT=3

# AI Analysis
AI_ANALYSIS_INTERVAL_MINUTES=15
```

### 5. Install Backend Dependencies

```bash
cd backend
npm install
```

### 6. Start Backend Server

```bash
# Development mode with auto-reload
npm run start:dev

# Or production mode
npm run build
npm run start:prod
```

Backend will start on `http://localhost:3000`

### 7. Install Frontend Dependencies

```bash
cd frontend
npm install
```

### 8. Start Frontend Development Server

```bash
npm run dev
```

Frontend will start on `http://localhost:5173`

### 9. Access the Application

Open your browser and navigate to:
```
http://localhost:5173
```

## Verification

### Check Backend Health
```bash
curl http://localhost:3000/health
```

Should return:
```json
{
  "status": "ok",
  "timestamp": "2024-06-30T10:00:00.000Z"
}
```

### Check Market Connection
```bash
curl http://localhost:3000/market/status
```

### View Application Logs

Check the terminal where you ran `npm run start:dev` for:
- MongoDB connection confirmation
- Upstox WebSocket connection status
- API requests and responses

## Troubleshooting

### MongoDB Connection Failed
```
Error: connect ECONNREFUSED 127.0.0.1:27017
```

**Solution:**
```bash
# macOS
brew services restart mongodb-community

# Linux
sudo systemctl restart mongodb

# Windows
net start MongoDB
```

### Upstox Connection Fails
Check that:
- API credentials are correct in `.env`
- Access token hasn't expired
- Market is open (IST 9:15 AM - 3:30 PM, Monday-Friday)

### OpenAI API Errors
- Verify API key is valid
- Check API quota at https://platform.openai.com/account/usage/overview
- Ensure account has credits

### Port Already in Use
If port 3000 or 5173 is in use:

```bash
# Backend (change PORT in .env)
PORT=3001 npm run start:dev

# Frontend (Vite will auto-select next available port)
npm run dev
```

### Node Modules Issues
```bash
rm -rf node_modules package-lock.json
npm install
```

## Next Steps

1. Go to Settings page and configure:
   - Upstox instrument key (default: NSE_EQ|INE848E01016)
   - Trade quantity
   - SL and target percentages
   - AI analysis interval

2. On Dashboard:
   - Click "Start Analysis" to begin
   - Monitor live price chart
   - Watch for AI decision notifications

3. View Reports:
   - Trade history with P&L
   - AI analysis history
   - Daily summaries
   - Export data as JSON/CSV

## Environment Variables Reference

| Variable | Description | Default |
|----------|-------------|---------|
| MONGO_URI | MongoDB connection string | mongodb://localhost:27017/trading-simulator |
| UPSTOX_API_KEY | Upstox API key | - |
| UPSTOX_API_SECRET | Upstox API secret | - |
| UPSTOX_ACCESS_TOKEN | Upstox access token | - |
| OPENAI_API_KEY | OpenAI API key | - |
| PORT | Backend server port | 3000 |
| NODE_ENV | Environment | development |
| DEFAULT_STOCK_SYMBOL | Upstox instrument key | `NSE_EQ|INE848E01016` |
| DEFAULT_STOCK_QUANTITY | Share quantity | 1 |
| BUY_SL_PERCENT | BUY stop loss % | 1 |
| BUY_TARGET_PERCENT | BUY target % | 3 |
| SELL_SL_PERCENT | SELL stop loss % | 1 |
| SELL_TARGET_PERCENT | SELL target % | 3 |
| AI_ANALYSIS_INTERVAL_MINUTES | Analysis frequency | 15 |

## Support & Documentation

- **API Documentation**: See API.md
- **Architecture**: See Architecture.md
- **Troubleshooting**: See above section
- **Code Quality**: ESLint and Prettier configured for code formatting
