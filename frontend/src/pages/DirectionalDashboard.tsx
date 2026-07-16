import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Card, CardContent, CardHeader, Chip, CircularProgress, Collapse, Grid, IconButton, Typography } from '@mui/material';
import api from '../services/api';
import { getFallbackSymbolLabel, getInstrumentLabelMap } from '../services/instrumentLabels';

function money(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : '0.00';
}

export default function DirectionalDashboard() {
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null);
  const { data, isLoading, refetch } = useQuery({ queryKey: ['directional-dashboard'], queryFn: () => api.getDirectionalDashboard().then((res) => res.data), refetchInterval: 2000 });
  //const startMutation = useMutation({ mutationFn: () => api.startDirectionalTrading(), onSuccess: () => refetch() });
  const startMutation = useMutation({
  mutationFn: async () => {
    console.log("Starting directional trading...");
    return api.startDirectionalTrading();
  },
  onSuccess: (data) => {
    console.log("startDirectionalTrading Success:", data);
    refetch();
  },
  onError: (error) => {
    console.error("Failed to start directional trading:", error);
  },
});
  const stopMutation = useMutation({ mutationFn: () => api.stopDirectionalTrading(), onSuccess: () => refetch() });
  const cards = data?.cards || [];
  const symbols = useMemo(() => cards.map((card: any) => card.symbol).filter(Boolean), [cards]);
  const labelsQuery = useQuery({ queryKey: ['directional-dashboard-labels', symbols], queryFn: () => getInstrumentLabelMap(symbols), enabled: symbols.length > 0, staleTime: 5 * 60 * 1000 });

  if (isLoading) return <Box display="flex" justifyContent="center"><CircularProgress /></Box>;

  const renderCard = (card: any) => {
    const expanded = expandedSymbol === card.symbol;
    const stockName = labelsQuery.data?.[card.symbol] || getFallbackSymbolLabel(card.symbol);
    const position = card.currentPosition || 'WAIT';
    const activeTrade = card.activeTrade;
    const indicators = card.indicators;
    const currentPnl = activeTrade
      ? activeTrade.direction === 'BUY'
        ? (Number(card.currentPrice || 0) - Number(activeTrade.entryPrice || 0)) * Number(activeTrade.quantity || 0)
        : (Number(activeTrade.entryPrice || 0) - Number(card.currentPrice || 0)) * Number(activeTrade.quantity || 0)
      : 0;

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
            action={<Chip label={position} color={position === 'BUY' ? 'success' : position === 'SELL' ? 'error' : 'default'} />}
          />
          <CardContent sx={{ pt: 0 }}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={2}><Typography color="textSecondary">Current Price</Typography><Typography variant="h6">${money(card.currentPrice)}</Typography></Grid>
              <Grid item xs={12} sm={3}><Typography color="textSecondary">Current AI Decision</Typography><Typography variant="h6">{position}</Typography></Grid>
              <Grid item xs={12} sm={3}><Typography color="textSecondary">Active Trade Status</Typography><Typography variant="h6">{activeTrade?.status || 'NONE'}</Typography></Grid>
              <Grid item xs={12} sm={3}><Typography color="textSecondary">Last Analysis Time</Typography><Typography variant="body1">{card.latestSignal?.createdAt ? new Date(card.latestSignal.createdAt).toLocaleTimeString() : '-'}</Typography></Grid>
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
                    <Grid item xs={6}><Typography color="textSecondary">Decision</Typography><Chip label={position} color={position === 'BUY' ? 'success' : position === 'SELL' ? 'error' : 'default'} /></Grid>
                    <Grid item xs={6}><Typography color="textSecondary">Confidence</Typography><Typography variant="h6">{card.latestSignal?.confidence || 0}%</Typography></Grid>
                    <Grid item xs={6}><Typography color="textSecondary">Risk</Typography><Typography>{card.latestSignal?.riskProfile || '-'}</Typography></Grid>
                    <Grid item xs={6}><Typography color="textSecondary">Next AI Analysis</Typography><Typography>{card.nextAIAnalysis || 0}m</Typography></Grid>
                    <Grid item xs={12}><Typography color="textSecondary">AI Reason</Typography><Typography>{card.latestSignal?.reason || '-'}</Typography></Grid>
                  </Grid>
                </Grid>
                <Grid item xs={12}>
                  <Box sx={{ backgroundColor: '#123f3f', borderRadius: 1, p: 2 }}>
                    <Typography variant="h6" gutterBottom>Active Trade</Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">Direction</Typography><Typography>{activeTrade?.direction || 'NONE'}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">Entry</Typography><Typography>${money(activeTrade?.entryPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">SL</Typography><Typography>${money(activeTrade?.stopLossPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">Target</Typography><Typography>${money(activeTrade?.targetPrice)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">Current P&L</Typography><Typography sx={{ color: currentPnl >= 0 ? 'green' : 'red' }}>${money(currentPnl)}</Typography></Grid>
                      <Grid item xs={6} md={2}><Typography color="textSecondary">Extensions</Typography><Typography>{activeTrade?.extensionCount || 0}</Typography></Grid>
                      {activeTrade?.isDerivative ? (
                        <Grid item xs={12}><Typography color="textSecondary">Quantity</Typography><Typography>Lots: {activeTrade?.lots || activeTrade?.inputQuantity} | Lot Size: {activeTrade?.lotSize || '-'} | Actual Quantity: {activeTrade?.quantity}</Typography></Grid>
                      ) : (
                        <Grid item xs={12}><Typography color="textSecondary">Quantity</Typography><Typography>{activeTrade?.quantity || 0}</Typography></Grid>
                      )}
                    </Grid>
                  </Box>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="h6" gutterBottom>Extension Information</Typography>
                  {(activeTrade?.extensions || []).length > 0 ? activeTrade.extensions.slice(-5).map((extension: any, index: number) => (
                    <Box key={`${extension.extensionTime || index}`} sx={{ mb: 1 }}>
                      <Typography>Old SL ${money(extension.oldStopLoss)} → New SL ${money(extension.newStopLoss)} | Old Target ${money(extension.oldTarget)} → New Target ${money(extension.newTarget)}</Typography>
                      <Typography color="textSecondary">{extension.reason || '-'}</Typography>
                    </Box>
                  )) : <Typography color="textSecondary">No extensions yet</Typography>}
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
          <CardHeader title="AI Directional Trading Engine" action={<Chip label={data?.running ? 'RUNNING' : 'STOPPED'} color={data?.running ? 'success' : 'default'} />} />
          <CardContent>
            <Box display="flex" gap={2}>
              <Button variant="contained" onClick={() => startMutation.mutate()} disabled={data?.running}>Start</Button>
              <Button variant="contained" color="error" onClick={() => stopMutation.mutate()} disabled={!data?.running}>Stop</Button>
            </Box>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12}>
        <Box sx={{ maxHeight: '70vh', overflowY: 'auto', pr: 1 }}>
          <Grid container spacing={2}>{cards.map(renderCard)}</Grid>
        </Box>
      </Grid>
      {(!data?.cards || data.cards.length === 0) && <Grid item xs={12}><Alert severity="info">No directional symbols configured.</Alert></Grid>}
    </Grid>
  );
}
