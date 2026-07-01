import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Grid,
  Card,
  CardContent,
  CardHeader,
  Button,
  Box,
  Typography,
  Chip,
  CircularProgress,
} from '@mui/material';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ComposedChart,
  Bar,
} from 'recharts';
import api from '../services/api';

function Dashboard() {
  const { data: dashboardData, isLoading, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.getDashboard().then((res) => res.data),
    refetchInterval: 2000,
  });

  const startAnalysisMutation = useMutation({
    mutationFn: () => api.startAnalysis(),
    onSuccess: () => refetch(),
  });

  const stopAnalysisMutation = useMutation({
    mutationFn: () => api.stopAnalysis(),
    onSuccess: () => refetch(),
  });

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  const candles = dashboardData?.candles || [];
  const indicators = dashboardData?.indicators;
  const activeTradePair = dashboardData?.activeTradePair;
  const analysisStatus = dashboardData?.analysisStatus;
  const statistics = dashboardData?.statistics;

  // Prepare chart data
  const chartData = candles.map((candle: any) => ({
    time: new Date(candle.timestamp).toLocaleTimeString(),
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: candle.volume / 1000, // Scale for visibility
  }));

  return (
    <Grid container spacing={3}>
      {/* Control Panel */}
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Analysis Control" />
          <CardContent>
            <Box display="flex" gap={2} alignItems="center">
              <Button
                variant="contained"
                color="success"
                onClick={() => startAnalysisMutation.mutate()}
                disabled={analysisStatus?.isRunning || startAnalysisMutation.isPending}
              >
                {startAnalysisMutation.isPending ? 'Starting...' : 'Start Analysis'}
              </Button>
              <Button
                variant="contained"
                color="error"
                onClick={() => stopAnalysisMutation.mutate()}
                disabled={!analysisStatus?.isRunning || stopAnalysisMutation.isPending}
              >
                {stopAnalysisMutation.isPending ? 'Stopping...' : 'Stop Analysis'}
              </Button>
              <Chip
                label={analysisStatus?.isRunning ? 'RUNNING' : 'STOPPED'}
                color={analysisStatus?.isRunning ? 'success' : 'default'}
                variant="outlined"
              />
              <Chip
                label={analysisStatus?.hasActiveTrade ? 'TRADING' : 'SCANNING'}
                color={analysisStatus?.hasActiveTrade ? 'warning' : 'default'}
                variant="outlined"
              />
              <Typography variant="body2" sx={{ marginLeft: 'auto' }}>
                Next Analysis: {Math.round(analysisStatus?.timeUntilNextAnalysis / 1000 / 60)}m
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Grid>

      {/* Current Price & Indicators */}
      <Grid item xs={12} md={6}>
        <Card>
          <CardHeader title="Current Market Data" />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography color="textSecondary">Current Price</Typography>
                <Typography variant="h5">${dashboardData?.currentPrice.toFixed(2)}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography color="textSecondary">Symbol</Typography>
                <Typography variant="h5">{dashboardData?.symbol}</Typography>
              </Grid>
              {indicators && (
                <>
                  <Grid item xs={4}>
                    <Typography color="textSecondary">EMA20</Typography>
                    <Typography>{indicators.ema20.toFixed(2)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography color="textSecondary">EMA50</Typography>
                    <Typography>{indicators.ema50.toFixed(2)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography color="textSecondary">RSI14</Typography>
                    <Typography>{indicators.rsi14.toFixed(2)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography color="textSecondary">ATR14</Typography>
                    <Typography>{indicators.atr14.toFixed(2)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography color="textSecondary">MACD</Typography>
                    <Typography>{indicators.macd.toFixed(4)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography color="textSecondary">ADX14</Typography>
                    <Typography>{indicators.adx14.toFixed(2)}</Typography>
                  </Grid>
                </>
              )}
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Statistics */}
      <Grid item xs={12} md={6}>
        <Card>
          <CardHeader title="Trading Statistics" />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography color="textSecondary">Total Pairs</Typography>
                <Typography variant="h5">{statistics?.totalPairs || 0}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography color="textSecondary">Win Rate</Typography>
                <Typography variant="h5">{statistics?.winRate || '0'}%</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography color="textSecondary">Winning Pairs</Typography>
                <Typography variant="h6">{statistics?.winningPairs || 0}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography color="textSecondary">Losing Pairs</Typography>
                <Typography variant="h6">{statistics?.losingPairs || 0}</Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography color="textSecondary">Total P&L</Typography>
                <Typography
                  variant="h6"
                  sx={{ color: (statistics?.totalProfitLoss || 0) >= 0 ? 'green' : 'red' }}
                >
                  ${parseFloat(statistics?.totalProfitLoss || 0).toFixed(2)}
                </Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Active Trade Pair */}
      {activeTradePair && activeTradePair.status === 'ACTIVE' && (
        <Grid item xs={12}>
          <Card sx={{ backgroundColor: '#1a3a3a' }}>
            <CardHeader title="Active Trade Pair" />
            <CardContent>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" sx={{ color: 'lightgreen' }}>
                    BUY Trade
                  </Typography>
                  <Typography>Entry: ${activeTradePair.buyTrade.entryPrice.toFixed(2)}</Typography>
                  <Typography>SL: ${activeTradePair.buyTrade.stopLossPrice.toFixed(2)}</Typography>
                  <Typography>Target: ${activeTradePair.buyTrade.targetPrice.toFixed(2)}</Typography>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" sx={{ color: 'lightcoral' }}>
                    SELL Trade
                  </Typography>
                  <Typography>Entry: ${activeTradePair.sellTrade.entryPrice.toFixed(2)}</Typography>
                  <Typography>SL: ${activeTradePair.sellTrade.stopLossPrice.toFixed(2)}</Typography>
                  <Typography>Target: ${activeTradePair.sellTrade.targetPrice.toFixed(2)}</Typography>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      )}

      {/* Candlestick Chart */}
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Price Action - 1 Minute" />
          <CardContent>
            <ResponsiveContainer width="100%" height={400}>
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis yAxisId="left" />
                <YAxis yAxisId="right" orientation="right" />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="volume" fill="#8884d8" opacity={0.6} name="Volume" />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="close"
                  stroke="#ff7300"
                  name="Close"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </Grid>

      {/* AI Analysis History */}
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Latest AI Analysis" />
          <CardContent>
            {dashboardData?.latestAnalysis ? (
              <Grid container spacing={2}>
                <Grid item xs={6} md={3}>
                  <Typography color="textSecondary">Decision</Typography>
                  <Chip
                    label={dashboardData.latestAnalysis.decision}
                    color={dashboardData.latestAnalysis.decision === 'YES' ? 'success' : 'default'}
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography color="textSecondary">Confidence</Typography>
                  <Typography variant="h6">{dashboardData.latestAnalysis.confidence}%</Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography color="textSecondary">Trend Strength</Typography>
                  <Typography variant="h6">{dashboardData.latestAnalysis.trendStrength}%</Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography color="textSecondary">Whipsaw Probability</Typography>
                  <Typography variant="h6">{dashboardData.latestAnalysis.whipsawProbability}%</Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography color="textSecondary">Reason</Typography>
                  <Typography>{dashboardData.latestAnalysis.reason}</Typography>
                </Grid>
              </Grid>
            ) : (
              <Typography>No analysis available yet</Typography>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

export default Dashboard;
