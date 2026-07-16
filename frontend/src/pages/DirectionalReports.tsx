import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CircularProgress, Grid, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, TextField, Select, MenuItem, FormControl, InputLabel, Box, TableSortLabel, Button, Tabs, Tab } from '@mui/material';
import api from '../services/api';
import { getFallbackSymbolLabel, getInstrumentLabelMap } from '../services/instrumentLabels';

function n(value: unknown, decimals = 2) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(decimals) : '0.00';
}

type SortField = 'entryTime' | 'profitLoss' | 'holdingTime';
type SortOrder = 'asc' | 'desc';

export default function DirectionalReports() {
  const [timePeriod, setTimePeriod] = useState<'today' | 'week' | 'month' | 'alltime' | 'custom'>('today');
  const [customDateFrom, setCustomDateFrom] = useState('');
  const [customDateTo, setCustomDateTo] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [exitReasonFilter, setExitReasonFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('entryTime');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [activeTab, setActiveTab] = useState(0);

  const { apiDateFrom, apiDateTo } = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    if (timePeriod === 'today') return { apiDateFrom: todayStr, apiDateTo: todayStr };
    if (timePeriod === 'week') {
      const d = new Date(today);
      d.setDate(d.getDate() - 6);
      return { apiDateFrom: d.toISOString().split('T')[0], apiDateTo: todayStr };
    }
    if (timePeriod === 'month') {
      const d = new Date(today.getFullYear(), today.getMonth(), 1);
      return { apiDateFrom: d.toISOString().split('T')[0], apiDateTo: todayStr };
    }
    if (timePeriod === 'custom') return { apiDateFrom: customDateFrom, apiDateTo: customDateTo };
    return { apiDateFrom: '', apiDateTo: '' };
  }, [timePeriod, customDateFrom, customDateTo]);

  const { data, isLoading } = useQuery({ queryKey: ['directional-reports', apiDateFrom, apiDateTo], queryFn: () => api.getDirectionalReports(apiDateFrom || undefined, apiDateTo || undefined).then((res) => res.data), refetchInterval: 5000 });
  
  const symbols = useMemo(() => {
    if (!data?.trades) return [];
    return Array.from(new Set(data.trades.map((t: any) => t.symbol)));
  }, [data?.trades]);
  
  const symbolLabelsQuery = useQuery({
    queryKey: ['directional-reports-labels', symbols],
    queryFn: () => getInstrumentLabelMap(symbols),
    enabled: symbols.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const filteredAndSortedTrades = useMemo(() => {
    if (!data?.trades) return [];
    
    let filtered = [...data.trades];
    
    if (symbolFilter) {
      filtered = filtered.filter(t => t.symbol === symbolFilter);
    }
    if (directionFilter) {
      filtered = filtered.filter(t => t.direction === directionFilter);
    }
    if (exitReasonFilter) {
      filtered = filtered.filter(t => t.exitReason === exitReasonFilter);
    }
    
    filtered.sort((a, b) => {
      let aVal: any, bVal: any;
      if (sortField === 'entryTime') {
        aVal = new Date(a.entryTime).getTime();
        bVal = new Date(b.entryTime).getTime();
      } else if (sortField === 'profitLoss') {
        aVal = Number(a.profitLoss || 0);
        bVal = Number(b.profitLoss || 0);
      } else if (sortField === 'holdingTime') {
        aVal = a.holdingTime || 0;
        bVal = b.holdingTime || 0;
      }
      return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
    });
    
    return filtered;
  }, [data?.trades, symbolFilter, directionFilter, exitReasonFilter, sortField, sortOrder]);

  const summary = useMemo(() => {
    const trades = filteredAndSortedTrades;
    const profits = trades.map(t => Number(t.profitLoss || 0));
    const wins = profits.filter(p => p > 0);
    const losses = profits.filter(p => p < 0);
    const grossProfit = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const netProfit = profits.reduce((a, b) => a + b, 0);
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? Infinity : 0);
    const avgHoldingTime = trades.filter(t => t.holdingTime).length 
      ? trades.filter(t => t.holdingTime).reduce((sum, t) => sum + t.holdingTime, 0) / trades.filter(t => t.holdingTime).length 
      : 0;
    
    return {
      totalTrades: trades.length,
      buyTrades: trades.filter(t => t.direction === 'BUY').length,
      sellTrades: trades.filter(t => t.direction === 'SELL').length,
      winningTrades: wins.length,
      losingTrades: losses.length,
      winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
      grossProfit,
      grossLoss,
      netProfit,
      averageProfit: wins.length ? grossProfit / wins.length : 0,
      averageLoss: losses.length ? grossLoss / losses.length : 0,
      profitFactor,
      averageHoldingTime: avgHoldingTime,
      extensionCount: trades.reduce((sum, t) => sum + Number(t.extensionCount || 0), 0),
      marketCloseExits: trades.filter(t => t.exitReason === 'MARKET_CLOSE').length,
      trailingStopExits: trades.filter(t => t.exitReason === 'TRAILING_STOP_HIT').length,
      targetExits: trades.filter(t => t.exitReason === 'TARGET_HIT').length,
      stopLossExits: trades.filter(t => t.exitReason === 'SL_HIT').length,
      totalCharges: trades.reduce((sum, t) => sum + (Number(t.charges) || 0), 0),
      netProfitAfterCharges: netProfit - trades.reduce((sum, t) => sum + (Number(t.charges) || 0), 0),
      chargesAsPercentOfGrossProfit: Math.abs(netProfit) > 0 ? (trades.reduce((sum, t) => sum + (Number(t.charges) || 0), 0) / Math.abs(netProfit)) * 100 : 0,
    };
  }, [filteredAndSortedTrades]);

  const uniqueSymbols = useMemo(() => {
    if (!data?.trades) return [];
    return Array.from(new Set(data.trades.map((t: any) => t.symbol)));
  }, [data?.trades]);

  const uniqueExitReasons = useMemo(() => {
    if (!data?.trades) return [];
    return Array.from(new Set(data.trades.map((t: any) => t.exitReason).filter(Boolean)));
  }, [data?.trades]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const exportCSV = () => {
    const headers = ['Entry Time', 'Exit Time', 'Stock', 'Direction', 'Entry Price', 'Exit Price', 'Quantity', 'Entry Value', 'Exit Value', 'Turnover', 'Holding Time', 'Exit Reason', 'Extensions', 'P/L', 'P/L %', 'Status'];
    const rows = filteredAndSortedTrades.map(t => [
      new Date(t.entryTime).toLocaleString(),
      t.exitTime ? new Date(t.exitTime).toLocaleString() : '',
      getFallbackSymbolLabel(t.symbol),
      t.direction,
      t.entryPrice,
      t.exitPrice || '',
      t.quantity,
      t.entryValue,
      t.exitValue,
      t.turnover,
      t.holdingTime,
      t.exitReason || '',
      t.extensionCount || 0,
      t.profitLoss || 0,
      t.profitLossPercent || 0,
      t.status
    ]);
    const csv = [headers, ...rows].map(row => row.join(',')).join('\\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `directional-trades-${Date.now()}.csv`;
    a.click();
  };

  const exportJSON = () => {
    const json = JSON.stringify(filteredAndSortedTrades, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `directional-trades-${Date.now()}.json`;
    a.click();
  };

  if (isLoading) return <CircularProgress />;

  const summaryItems = [
    ['Total Trades', summary.totalTrades],
    ['Winning Trades', summary.winningTrades],
    ['Losing Trades', summary.losingTrades],
    ['BUY Trades', summary.buyTrades],
    ['SELL Trades', summary.sellTrades],
    ['Win Rate', `${n(summary.winRate)}%`],
    ['Gross Profit', n(summary.grossProfit)],
    ['Gross Loss', n(summary.grossLoss)],
    ['Net Profit', n(summary.netProfit)],
    ['— Charges —', '—'],
    ['Est. Charges', n(summary.totalCharges || 0)],
    ['Net P/L After Charges', n(summary.netProfitAfterCharges || 0)],
    ['Charges % Gross P/L', `${n(summary.chargesAsPercentOfGrossProfit || 0)}%`],
    ['Average Profit', n(summary.averageProfit)],
    ['Average Loss', n(summary.averageLoss)],
    ['Profit Factor', summary.profitFactor === Infinity ? '∞' : n(summary.profitFactor)],
    ['Avg Holding Time', `${n(summary.averageHoldingTime)}m`],
    ['Longest Win Streak', data?.summary?.longestWinningStreak || 0],
    ['Longest Loss Streak', data?.summary?.longestLosingStreak || 0],
    ['Extension Count', summary.extensionCount],
    ['Avg Extensions/Trade', n(summary.extensionCount / (summary.totalTrades || 1))],
    ['Trailing Stop Exits', summary.trailingStopExits],
    ['Market Close Exits', summary.marketCloseExits],
    ['Target Exits', summary.targetExits],
    ['Stop Loss Exits', summary.stopLossExits],
    ['— Transaction —', '—'],
    ['Total Turnover', n(data?.transactionAnalytics?.totalTurnover || 0)],
    ['Avg Turnover/Trade', n(data?.transactionAnalytics?.averageTurnover || 0)],
    ['Largest Trade Value', n(data?.transactionAnalytics?.largestTradeValue || 0)],
    ['Smallest Trade Value', n(data?.transactionAnalytics?.smallestTradeValue || 0)],
  ];

  return (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        {(['today', 'week', 'month', 'alltime', 'custom'] as const).map((period) => (
          <Button
            key={period}
            variant={timePeriod === period ? 'contained' : 'outlined'}
            size="small"
            onClick={() => setTimePeriod(period)}
          >
            {period === 'today' ? 'Today' : period === 'week' ? 'This Week' : period === 'month' ? 'This Month' : period === 'alltime' ? 'All Time' : 'Custom Range'}
          </Button>
        ))}
        {timePeriod === 'custom' && (
          <>
            <TextField size="small" label="From" type="date" InputLabelProps={{ shrink: true }} value={customDateFrom} onChange={(e) => setCustomDateFrom(e.target.value)} />
            <TextField size="small" label="To" type="date" InputLabelProps={{ shrink: true }} value={customDateTo} onChange={(e) => setCustomDateTo(e.target.value)} />
          </>
        )}
      </Box>
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Directional Trading Analytics Dashboard" />
        <CardContent>
          <Grid container spacing={2}>
            {summaryItems.map(([label, value]) => (
              <Grid item xs={6} md={3} key={label as string}>
                <Typography color="textSecondary" variant="body2">{label}</Typography>
                <Typography variant="h6">{value ?? 0}</Typography>
              </Grid>
            ))}
          </Grid>
        </CardContent>
      </Card>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
          <Tab label="Trade History" />
          <Tab label="Stock Analytics" />
          <Tab label="Confidence Analytics" />
          <Tab label="Time Analytics" />
          <Tab label="Exit Analytics" />
          <Tab label="Transaction Analytics" />
          <Tab label="Equity Curve" />
        </Tabs>
      </Box>

      {activeTab === 0 && (
        <Card>
          <CardHeader title="Trade History" action={
            <Box>
              <Button onClick={exportCSV} sx={{ mr: 1 }}>Export CSV</Button>
              <Button onClick={exportJSON}>Export JSON</Button>
            </Box>
          } />
          <CardContent>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Stock</InputLabel>
                  <Select value={symbolFilter} onChange={(e) => setSymbolFilter(e.target.value)} label="Stock">
                    <MenuItem value="">All</MenuItem>
                    {uniqueSymbols.map((sym: string) => (
                      <MenuItem key={sym} value={sym}>{symbolLabelsQuery.data?.[sym] || getFallbackSymbolLabel(sym)}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Direction</InputLabel>
                  <Select value={directionFilter} onChange={(e) => setDirectionFilter(e.target.value)} label="Direction">
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="BUY">BUY</MenuItem>
                    <MenuItem value="SELL">SELL</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Exit Reason</InputLabel>
                  <Select value={exitReasonFilter} onChange={(e) => setExitReasonFilter(e.target.value)} label="Exit Reason">
                    <MenuItem value="">All</MenuItem>
                    {uniqueExitReasons.map((reason: string) => (
                      <MenuItem key={reason} value={reason}>{reason}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>

            <TableContainer component={Paper}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell><TableSortLabel active={sortField === 'entryTime'} direction={sortField === 'entryTime' ? sortOrder : 'desc'} onClick={() => handleSort('entryTime')}>Entry Time</TableSortLabel></TableCell>
                    <TableCell>Exit Time</TableCell>
                    <TableCell>Stock</TableCell>
                    <TableCell>Direction</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell align="right">Input Qty</TableCell>
                    <TableCell align="right">Lots</TableCell>
                    <TableCell align="right">Lot Size</TableCell>
                    <TableCell align="right">Actual Qty</TableCell>
                    <TableCell align="right">Entry Price</TableCell>
                    <TableCell align="right">Exit Price</TableCell>
                    <TableCell align="right">Qty</TableCell>
                    <TableCell align="right">Entry Value</TableCell>
                    <TableCell align="right">Exit Value</TableCell>
                    <TableCell align="right">Turnover</TableCell>
                    <TableCell><TableSortLabel active={sortField === 'holdingTime'} direction={sortField === 'holdingTime' ? sortOrder : 'desc'} onClick={() => handleSort('holdingTime')}>Hold Time</TableSortLabel></TableCell>
                    <TableCell>Exit Reason</TableCell>
                    <TableCell align="right">Ext</TableCell>
                    <TableCell align="right"><TableSortLabel active={sortField === 'profitLoss'} direction={sortField === 'profitLoss' ? sortOrder : 'desc'} onClick={() => handleSort('profitLoss')}>P/L</TableSortLabel></TableCell>
                    <TableCell align="right">P/L %</TableCell>
                    <TableCell align="right">Charges</TableCell>
                    <TableCell align="right">Net P/L After Charges</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredAndSortedTrades.map((trade: any) => {
                    const pnl = Number(trade.profitLoss || 0);
                    return (
                      <TableRow key={trade.tradeId}>
                        <TableCell>{new Date(trade.entryTime).toLocaleString()}</TableCell>
                        <TableCell>{trade.exitTime ? new Date(trade.exitTime).toLocaleString() : '-'}</TableCell>
                        <TableCell>{symbolLabelsQuery.data?.[trade.symbol] || getFallbackSymbolLabel(trade.symbol)}</TableCell>
                        <TableCell><Typography color={trade.direction === 'BUY' ? 'success.main' : 'error.main'}>{trade.direction}</Typography></TableCell>
                        <TableCell>{trade.instrumentType || 'EQUITY'}</TableCell>
                        <TableCell align="right">{trade.inputQuantity ?? trade.quantity}</TableCell>
                        <TableCell align="right">{trade.lots ?? '-'}</TableCell>
                        <TableCell align="right">{trade.lotSize ?? '-'}</TableCell>
                        <TableCell align="right">{trade.actualQuantity ?? trade.quantity}</TableCell>
                        <TableCell align="right">{n(trade.entryPrice)}</TableCell>
                        <TableCell align="right">{trade.exitPrice ? n(trade.exitPrice) : '-'}</TableCell>
                        <TableCell align="right">{trade.quantity}</TableCell>
                        <TableCell align="right">{n(trade.entryValue)}</TableCell>
                        <TableCell align="right">{n(trade.exitValue)}</TableCell>
                        <TableCell align="right">{n(trade.turnover)}</TableCell>
                        <TableCell>{n(trade.holdingTime)}m</TableCell>
                        <TableCell>{trade.exitReason || '-'}</TableCell>
                        <TableCell align="right">{trade.extensionCount || 0}</TableCell>
                        <TableCell align="right"><Typography color={pnl >= 0 ? 'success.main' : 'error.main'}>{pnl >= 0 ? '+' : ''}{n(pnl)}</Typography></TableCell>
                        <TableCell align="right"><Typography color={pnl >= 0 ? 'success.main' : 'error.main'}>{pnl >= 0 ? '+' : ''}{n(trade.profitLossPercent)}%</Typography></TableCell>
                        <TableCell align="right">{n(trade.charges)}</TableCell>
                        <TableCell align="right"><Typography color={(Number(trade.netProfitAfterCharges) || 0) >= 0 ? 'success.main' : 'error.main'}>{(Number(trade.netProfitAfterCharges) || 0) >= 0 ? '+' : ''}{n(trade.netProfitAfterCharges)}</Typography></TableCell>
                        <TableCell>{trade.status}</TableCell>
                      </TableRow>
                    );
                  })}
                  {filteredAndSortedTrades.length === 0 && (
                    <TableRow><TableCell colSpan={22} align="center"><Typography color="textSecondary">No trades found</Typography></TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {activeTab === 1 && (
        <Card>
          <CardHeader title="Stock Analytics" subheader="Performance by stock symbol" />
          <CardContent>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Stock</TableCell>
                    <TableCell align="right">Trades</TableCell>
                    <TableCell align="right">Wins</TableCell>
                    <TableCell align="right">Losses</TableCell>
                    <TableCell align="right">Win Rate</TableCell>
                    <TableCell align="right">Gross Profit</TableCell>
                    <TableCell align="right">Gross Loss</TableCell>
                    <TableCell align="right">Net Profit</TableCell>
                    <TableCell align="right">Avg Hold Time</TableCell>
                    <TableCell align="right">Avg Ext</TableCell>
                    <TableCell align="right">Best Trade</TableCell>
                    <TableCell align="right">Worst Trade</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data?.stockAnalytics?.map((row: any) => (
                    <TableRow key={row.symbol}>
                      <TableCell>{symbolLabelsQuery.data?.[row.symbol] || getFallbackSymbolLabel(row.symbol)}</TableCell>
                      <TableCell align="right">{row.trades}</TableCell>
                      <TableCell align="right">{row.wins}</TableCell>
                      <TableCell align="right">{row.losses}</TableCell>
                      <TableCell align="right">{n(row.winRate)}%</TableCell>
                      <TableCell align="right">{n(row.grossProfit)}</TableCell>
                      <TableCell align="right">{n(row.grossLoss)}</TableCell>
                      <TableCell align="right"><Typography color={row.netProfit >= 0 ? 'success.main' : 'error.main'}>{n(row.netProfit)}</Typography></TableCell>
                      <TableCell align="right">{n(row.averageHoldingTime)}m</TableCell>
                      <TableCell align="right">{n(row.averageExtensions, 1)}</TableCell>
                      <TableCell align="right"><Typography color="success.main">+{n(row.bestTrade)}</Typography></TableCell>
                      <TableCell align="right"><Typography color="error.main">{n(row.worstTrade)}</Typography></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {activeTab === 2 && (
        <Card>
          <CardHeader title="Confidence Analytics" subheader="Performance by AI confidence range" />
          <CardContent>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Confidence Range</TableCell>
                    <TableCell align="right">Trades</TableCell>
                    <TableCell align="right">Win Rate</TableCell>
                    <TableCell align="right">Gross Profit</TableCell>
                    <TableCell align="right">Gross Loss</TableCell>
                    <TableCell align="right">Net Profit</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data?.confidenceAnalytics?.map((row: any) => (
                    <TableRow key={row.range}>
                      <TableCell>{row.range}</TableCell>
                      <TableCell align="right">{row.trades}</TableCell>
                      <TableCell align="right">{n(row.winRate)}%</TableCell>
                      <TableCell align="right">{n(row.grossProfit)}</TableCell>
                      <TableCell align="right">{n(row.grossLoss)}</TableCell>
                      <TableCell align="right"><Typography color={row.netProfit >= 0 ? 'success.main' : 'error.main'}>{n(row.netProfit)}</Typography></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {activeTab === 3 && (
        <Card>
          <CardHeader title="Time Analytics" subheader="Performance by entry time" />
          <CardContent>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Time Range</TableCell>
                    <TableCell align="right">Trades</TableCell>
                    <TableCell align="right">Win Rate</TableCell>
                    <TableCell align="right">Net Profit</TableCell>
                    <TableCell align="right">Avg Hold Time</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data?.timeAnalytics?.map((row: any) => (
                    <TableRow key={row.timeRange}>
                      <TableCell>{row.timeRange}</TableCell>
                      <TableCell align="right">{row.trades}</TableCell>
                      <TableCell align="right">{n(row.winRate)}%</TableCell>
                      <TableCell align="right"><Typography color={row.netProfit >= 0 ? 'success.main' : 'error.main'}>{n(row.netProfit)}</Typography></TableCell>
                      <TableCell align="right">{n(row.averageHoldingTime)}m</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {activeTab === 4 && (
        <Card>
          <CardHeader title="Exit Analytics" subheader="Performance by exit reason" />
          <CardContent>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Exit Reason</TableCell>
                    <TableCell align="right">Trades</TableCell>
                    <TableCell align="right">Win Rate</TableCell>
                    <TableCell align="right">Avg Profit</TableCell>
                    <TableCell align="right">Avg Loss</TableCell>
                    <TableCell align="right">Net Profit</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data?.exitAnalytics?.map((row: any) => (
                    <TableRow key={row.exitReason}>
                      <TableCell>{row.exitReason}</TableCell>
                      <TableCell align="right">{row.trades}</TableCell>
                      <TableCell align="right">{n(row.winRate)}%</TableCell>
                      <TableCell align="right">{n(row.averageProfit)}</TableCell>
                      <TableCell align="right">{n(row.averageLoss)}</TableCell>
                      <TableCell align="right"><Typography color={row.netProfit >= 0 ? 'success.main' : 'error.main'}>{n(row.netProfit)}</Typography></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {activeTab === 5 && (
        <Card>
          <CardHeader title="Transaction Analytics" subheader="Trade value and turnover analysis" />
          <CardContent>
            <Grid container spacing={3}>
              <Grid item xs={12} md={3}>
                <Typography variant="h6">{n(data?.transactionAnalytics?.totalTurnover)}</Typography>
                <Typography color="textSecondary">Total Turnover</Typography>
              </Grid>
              <Grid item xs={12} md={3}>
                <Typography variant="h6">{n(data?.transactionAnalytics?.averageTurnover)}</Typography>
                <Typography color="textSecondary">Average Turnover</Typography>
              </Grid>
              <Grid item xs={12} md={3}>
                <Typography variant="h6">{n(data?.transactionAnalytics?.largestTradeValue)}</Typography>
                <Typography color="textSecondary">Largest Trade Value</Typography>
              </Grid>
              <Grid item xs={12} md={3}>
                <Typography variant="h6">{n(data?.transactionAnalytics?.smallestTradeValue)}</Typography>
                <Typography color="textSecondary">Smallest Trade Value</Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {activeTab === 6 && (
        <Card>
          <CardHeader title="Equity Curve" subheader="Cumulative profit over time" />
          <CardContent>
            <Box sx={{ height: 400, position: 'relative' }}>
              {data?.equityCurve && data.equityCurve.length > 0 ? (
                <svg width="100%" height="100%" viewBox="0 0 800 400">
                  <line x1="50" y1="350" x2="750" y2="350" stroke="#666" strokeWidth="2" />
                  <line x1="50" y1="50" x2="50" y2="350" stroke="#666" strokeWidth="2" />
                  {(() => {
                    const points = data.equityCurve;
                    const maxEquity = Math.max(...points.map((p: any) => p.equity), 0);
                    const minEquity = Math.min(...points.map((p: any) => p.equity), 0);
                    const range = maxEquity - minEquity || 1;
                    const xStep = 700 / (points.length || 1);
                    const path = points.map((p: any, i: number) => {
                      const x = 50 + i * xStep;
                      const y = 350 - ((p.equity - minEquity) / range) * 300;
                      return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                    }).join(' ');
                    return <path d={path} fill="none" stroke="#4caf50" strokeWidth="2" />;
                  })()}
                </svg>
              ) : (
                <Typography color="textSecondary" align="center">No data available</Typography>
              )}
            </Box>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
