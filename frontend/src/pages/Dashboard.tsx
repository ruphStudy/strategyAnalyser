import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Card, CardContent, CardHeader, Chip, CircularProgress, Collapse, Grid, IconButton, Typography } from '@mui/material';
import api from '../services/api';
import { getFallbackSymbolLabel, getInstrumentLabelMap } from '../services/instrumentLabels';

function money(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : '0.00';
}

export default function Dashboard() {
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: () => api.getDashboard().then((res) => res.data), refetchInterval: 2000 });
  const startMutation = useMutation({
    mutationFn: async () => {
      console.log("Starting hedged trading...");
      return api.startAnalysis();
    },
    onSuccess: async (data) => {
      console.log("startAnalysis Success:", data);
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await refetch();
    },
    onError: (error) => {
      console.error("Failed to start hedged trading:", error);
    },
  });
  const stopMutation = useMutation({ 
    mutationFn: () => api.stopAnalysis(), 
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await refetch();
    }
  });
  const cards = data?.cards || [];
  const symbols = useMemo(() => cards.map((card: any) => card.symbol).filter(Boolean), [cards]);
  const labelsQuery = useQuery({ queryKey: ['dashboard-labels', symbols], queryFn: () => getInstrumentLabelMap(symbols), enabled: symbols.length > 0, staleTime: 5 * 60 * 1000 });

  if (isLoading) return <Box display="flex" justifyContent="center"><CircularProgress /></Box>;

  const renderCard = (card: any) => {
    const expanded = expandedSymbol === card.symbol;
    const stockName = labelsQuery.data?.[card.symbol] || getFallbackSymbolLabel(card.symbol);
    const activeTradePair = card.activeTradePair;
    const indicators = card.indicators;
    const latestAnalysis = card.latestAnalysis;
    const statistics = card.statistics;
    
    const buyTrade = activeTradePair?.buyTrade;
    const sellTrade = activeTradePair?.sellTrade;
    const currentPrice = Number(card.currentPrice || 0);
    const buyPnl = buyTrade?.status === 'ACTIVE' ? (currentPrice - Number(buyTrade.entryPrice || 0)) * Number(buyTrade.quantity || 0) : 0;
    const sellPnl = sellTrade?.status === 'ACTIVE' ? (Number(sellTrade.entryPrice || 0) - currentPrice) * Number(sellTrade.quantity || 0) : 0;
    const totalPnl = buyPnl + sellPnl;

    const position = activeTradePair?.status === 'ACTIVE' ? 'TRADING' : (latestAnalysis?.decision || 'SCANNING');

    return (
      <Grid item xs={12} key={card.symbol}>
        <Card>
          <CardHeader
            title={(
              <Box display="flex" alignItems="center" gap={1}>
                <IconButton size="small" onClick={() => setExpandedSymbol(expanded ? null : card.symbol)} aria-label={expanded ? 'Collapse' : 'Expand'}>
                  <Typography>{expanded ? '▼' : '▶'}</Typography>
                </IconButton>
                <Box>
                  <Typography variant="h6">{stockName}</Typography>
                  <Typography variant="body2" color="textSecondary">{card.symbol}</Typography>
                </Box>
              </Box>
            )}
            action={<Chip label={position} color={activeTradePair?.status === 'ACTIVE' ? 'warning' : 'default'} />}
          />
          <CardContent sx={{ pt: 0 }}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={2}><Typography color="textSecondary">Current Price</Typography><Typography variant="h6">${money(currentPrice)}</Typography></Grid>
              <Grid item xs={12} sm={3}><Typography color="textSecondary">Analysis Status</Typography><Typography variant="h6">{latestAnalysis?.marketCondition || 'WAITING'}</Typography></Grid>
              <Grid item xs={12} sm={3}><Typography color="textSecondary">Active Trade Status</Typography><Typography variant="h6">{activeTradePair?.status || 'NONE'}</Typography></Grid>
              <Grid item xs={12} sm={3}><Typography color="textSecondary">Last Analysis Time</Typography><Typography variant="body1">{latestAnalysis?.timestamp ? new Date(latestAnalysis.timestamp).toLocaleTimeString() : '-'}</Typography></Grid>
              <Grid item xs={12} sm={1}><Button size="small" variant="outlined" onClick={() => setExpandedSymbol(expanded ? null : card.symbol)}>{expanded ? 'Close' : 'Open'}</Button></Grid>
            </Grid>

            <Collapse in={expanded} timeout="auto" unmountOnExit>
              <Grid container spacing={3} sx={{ mt: 1 }}>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" gutterBottom>Current Indicators</Typography>
                  <Grid container spacing={2}>
                    {['ema20', 'ema50', 'rsi14', 'atr14', 'macd', 'adx14', 'vwap'].map((key) => (
                      <Grid item xs={4} key={key}><Typography color="textSecondary">{key.toUpperCase()}</Typography><Typography>{money(indicators?.[key])}</Typography></Grid>
                    ))}
                  </Grid>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" gutterBottom>AI Analysis</Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={6}><Typography color="textSecondary">Decision</Typography><Chip label={latestAnalysis?.decision || 'WAIT'} color={latestAnalysis?.decision === 'YES' ? 'success' : 'default'} /></Grid>
                    <Grid item xs={6}><Typography color="textSecondary">Confidence</Typography><Typography variant="h6">{latestAnalysis?.confidence || 0}%</Typography></Grid>
                    <Grid item xs={6}><Typography color="textSecondary">Trend Strength</Typography><Typography>{latestAnalysis?.trendStrength || 0}%</Typography></Grid>
                    <Grid item xs={6}><Typography color="textSecondary">Whipsaw Prob</Typography><Typography>{latestAnalysis?.whipsawProbability || 0}%</Typography></Grid>
                    <Grid item xs={12}><Typography color="textSecondary">AI Reason</Typography><Typography>{latestAnalysis?.reason || '-'}</Typography></Grid>
                  </Grid>
                </Grid>
                <Grid item xs={12}>
                  <Box sx={{ backgroundColor: '#123f3f', borderRadius: 1, p: 2 }}>
                    <Typography variant="h6" gutterBottom>Active Trade Pair</Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">BUY Entry</Typography><Typography>${money(buyTrade?.entryPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">BUY SL</Typography><Typography>${money(buyTrade?.stopLossPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">BUY Target</Typography><Typography>${money(buyTrade?.targetPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">BUY P&L</Typography><Typography sx={{ color: buyPnl >= 0 ? 'green' : 'red' }}>${money(buyPnl)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">BUY Status</Typography><Typography>{buyTrade?.status || 'NONE'}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">BUY Qty</Typography><Typography>{buyTrade?.quantity || 0}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SELL Entry</Typography><Typography>${money(sellTrade?.entryPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SELL SL</Typography><Typography>${money(sellTrade?.stopLossPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SELL Target</Typography><Typography>${money(sellTrade?.targetPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SELL P&L</Typography><Typography sx={{ color: sellPnl >= 0 ? 'green' : 'red' }}>${money(sellPnl)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SELL Status</Typography><Typography>{sellTrade?.status || 'NONE'}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SELL Qty</Typography><Typography>{sellTrade?.quantity || 0}</Typography></Grid>
                      <Grid item xs={12}><Typography color="textSecondary">Total Current P&L</Typography><Typography variant="h6" sx={{ color: totalPnl >= 0 ? 'green' : 'red' }}>${money(totalPnl)}</Typography></Grid>
                    </Grid>
                  </Box>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="h6" gutterBottom>Statistics</Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={6} md={3}><Typography color="textSecondary">Total Trades</Typography><Typography>{statistics?.totalTrades || 0}</Typography></Grid>
                    <Grid item xs={6} md={3}><Typography color="textSecondary">Win Rate</Typography><Typography>{money(statistics?.winRate || 0)}%</Typography></Grid>
                    <Grid item xs={6} md={3}><Typography color="textSecondary">Total P&L</Typography><Typography sx={{ color: (statistics?.totalProfitLoss || 0) >= 0 ? 'green' : 'red' }}>${money(statistics?.totalProfitLoss)}</Typography></Grid>
                    <Grid item xs={6} md={3}><Typography color="textSecondary">Avg Hold Time</Typography><Typography>{money(statistics?.averageHoldingTime || 0)}m</Typography></Grid>
                  </Grid>
                </Grid>
              </Grid>
            </Collapse>
          </CardContent>
        </Card>
      </Grid>
    );
  };

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="AI Hedged Pair Trading Engine" action={<Chip label={data?.analysisStatus?.running ? 'RUNNING' : 'STOPPED'} color={data?.analysisStatus?.running ? 'success' : 'default'} />} />
          <CardContent>
            <Box display="flex" gap={2}>
              <Button variant="contained" onClick={() => startMutation.mutate()} disabled={data?.analysisStatus?.running}>Start</Button>
              <Button variant="contained" color="error" onClick={() => stopMutation.mutate()} disabled={!data?.analysisStatus?.running}>Stop</Button>
            </Box>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12}>
        <Box sx={{ maxHeight: '70vh', overflowY: 'auto', pr: 1 }}>
          <Grid container spacing={2}>{cards.map(renderCard)}</Grid>
        </Box>
      </Grid>
      {(!data?.cards || data.cards.length === 0) && <Grid item xs={12}><Alert severity="info">No hedged symbols configured.</Alert></Grid>}
    </Grid>
  );
}
