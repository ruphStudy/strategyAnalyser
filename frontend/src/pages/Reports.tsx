import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  Grid,
  Typography,
  Button,
  CircularProgress,
  Box,
  Tabs,
  Tab,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material';
import api from '../services/api';
import AnalyticsSummary from '../components/analytics/AnalyticsSummary';
import AnalyticsTable from '../components/analytics/AnalyticsTable';
import { getFallbackSymbolLabel, getInstrumentLabelMap } from '../services/instrumentLabels';

const n = (value: unknown, decimals = 2) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(decimals) : '0.00';
};

type SortField = 'entryTime' | 'profitLoss' | 'holdingTime';
type SortOrder = 'asc' | 'desc';

function Reports() {
  const [activeTab, setActiveTab] = useState(0);
  const [timePeriod, setTimePeriod] = useState<'today' | 'week' | 'month' | 'alltime' | 'custom'>('today');
  const [customDateFrom, setCustomDateFrom] = useState('');
  const [customDateTo, setCustomDateTo] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('entryTime');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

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

  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.getSettings().then((res) => res.data),
  });

  const symbols = Array.isArray(settings?.watchlist) && settings.watchlist.length > 0
    ? settings.watchlist
    : settings?.selectedStock ? [settings.selectedStock] : [];

  const symbolLabelsQuery = useQuery({
    queryKey: ['report-symbol-labels', symbols],
    queryFn: () => getInstrumentLabelMap(symbols),
    enabled: symbols.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const { data: reportData, isLoading: reportLoading } = useQuery({
    queryKey: ['hedged-reports', symbols, apiDateFrom, apiDateTo],
    queryFn: async () => {
      const reports = await Promise.all(symbols.map((symbol: string) => api.getTradeHistoryReport(symbol, apiDateFrom || undefined, apiDateTo || undefined).then((res) => res.data)));
      const allTrades = reports.flatMap((report: any) => (report.trades || []));
      const allStockAnalytics = reports.flatMap((report: any) => (report.stockAnalytics || []));
      const allTimeAnalytics = reports.flatMap((report: any) => (report.timeAnalytics || []));
      const allExitAnalytics = reports.flatMap((report: any) => (report.exitAnalytics || []));
      const allProfits = allTrades.map((t: any) => Number(t.profitLoss || 0));
      const wins = allProfits.filter((p: number) => p > 0);
      const losses = allProfits.filter((p: number) => p < 0);
      const grossProfit = wins.reduce((a, b) => a + b, 0);
      const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
      const netProfit = allProfits.reduce((a, b) => a + b, 0);
      const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

      return {
        summary: {
          totalTrades: allTrades.length,
          winningTrades: wins.length,
          losingTrades: losses.length,
          buyTrades: allTrades.length,
          sellTrades: allTrades.length,
          winRate: allTrades.length ? (wins.length / allTrades.length) * 100 : 0,
          grossProfit,
          grossLoss,
          netProfit,
          averageProfit: wins.length ? grossProfit / wins.length : 0,
          averageLoss: losses.length ? grossLoss / losses.length : 0,
          profitFactor,
          averageHoldingTime: allTrades.filter((t: any) => t.holdingTime).length
            ? allTrades.filter((t: any) => t.holdingTime).reduce((sum: number, t: any) => sum + t.holdingTime, 0) / allTrades.filter((t: any) => t.holdingTime).length
            : 0,
          longestWinningStreak: 0,
          longestLosingStreak: 0,
          marketCloseExits: allTrades.filter((t: any) => t.buyTrade?.closeReason === 'MARKET_CLOSE' || t.sellTrade?.closeReason === 'MARKET_CLOSE').length,
          targetExits: allTrades.filter((t: any) => t.buyTrade?.closeReason === 'TARGET_HIT' || t.sellTrade?.closeReason === 'TARGET_HIT').length,
          stopLossExits: allTrades.filter((t: any) => t.buyTrade?.closeReason === 'SL_HIT' || t.sellTrade?.closeReason === 'SL_HIT').length,
          totalCharges: allTrades.reduce((sum: number, t: any) => sum + (t.totalCharges || 0), 0),
          netProfitAfterCharges: netProfit - allTrades.reduce((sum: number, t: any) => sum + (t.totalCharges || 0), 0),
          chargesAsPercentOfGrossProfit: Math.abs(netProfit) > 0 ? (allTrades.reduce((sum: number, t: any) => sum + (t.totalCharges || 0), 0) / Math.abs(netProfit)) * 100 : 0,
        },
        trades: allTrades.sort((a: any, b: any) => new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime()),
        stockAnalytics: allStockAnalytics,
        timeAnalytics: allTimeAnalytics,
        exitAnalytics: allExitAnalytics,
        transactionAnalytics: (() => {
          const turnovers = allTrades.map((t: any) => {
            const entryVal = (t.buyTrade?.entryPrice || 0) * (t.buyTrade?.quantity || 0) + (t.sellTrade?.entryPrice || 0) * (t.sellTrade?.quantity || 0);
            const exitVal = (t.buyTrade?.exitPrice || 0) * (t.buyTrade?.quantity || 0) + (t.sellTrade?.exitPrice || 0) * (t.sellTrade?.quantity || 0);
            return entryVal + exitVal;
          });
          const total = turnovers.reduce((a: number, b: number) => a + b, 0);
          const positiveTurnovers = turnovers.filter((v: number) => v > 0);
          return {
            totalTurnover: total,
            averageTurnover: turnovers.length ? total / turnovers.length : 0,
            largestTradeValue: positiveTurnovers.length ? Math.max(...positiveTurnovers) : 0,
            smallestTradeValue: positiveTurnovers.length ? Math.min(...positiveTurnovers) : 0,
          };
        })(),
      };
    },
    enabled: symbols.length > 0,
  });

  const filteredAndSortedTrades = useMemo(() => {
    if (!reportData?.trades) return [];
    let filtered = [...reportData.trades];
    if (symbolFilter) filtered = filtered.filter((t: any) => t.symbol === symbolFilter);
    filtered.sort((a: any, b: any) => {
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
  }, [reportData?.trades, symbolFilter, sortField, sortOrder]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field as SortField);
      setSortOrder('desc');
    }
  };

  const exportCSV = () => {
    const headers = ['Entry Time', 'Exit Time', 'Stock', 'Buy Entry', 'Buy Exit', 'Buy Result', 'Sell Entry', 'Sell Exit', 'Sell Result', 'Pair Close Reason', 'Quantity', 'Holding Time', 'P/L', 'P/L %', 'Status'];
    const rows = filteredAndSortedTrades.map((t: any) => [
      new Date(t.entryTime).toLocaleString(),
      t.exitTime ? new Date(t.exitTime).toLocaleString() : '',
      getFallbackSymbolLabel(t.symbol),
      t.buyTrade?.entryPrice || '',
      t.buyTrade?.exitPrice || '',
      t.buyTrade?.closeReason || 'ACTIVE',
      t.sellTrade?.entryPrice || '',
      t.sellTrade?.exitPrice || '',
      t.sellTrade?.closeReason || 'ACTIVE',
      t.pairCloseReason || '',
      t.buyTrade?.quantity || '',
      t.holdingTime || '',
      t.profitLoss || 0,
      t.profitLossPercent || 0,
      t.status || 'CLOSED'
    ]);
    const csv = [headers, ...rows].map(row => row.join(',')).join('\\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hedged-trades-${Date.now()}.csv`;
    a.click();
  };

  const exportJSON = () => {
    const json = JSON.stringify(filteredAndSortedTrades, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hedged-trades-${Date.now()}.json`;
    a.click();
  };

  if (settingsLoading || reportLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  const summary = reportData?.summary || {
    totalTrades: 0,
    winningTrades: 0,
    losingTrades: 0,
    buyTrades: 0,
    sellTrades: 0,
    winRate: 0,
    grossProfit: 0,
    grossLoss: 0,
    netProfit: 0,
    averageProfit: 0,
    averageLoss: 0,
    profitFactor: 0,
    averageHoldingTime: 0,
    longestWinningStreak: 0,
    longestLosingStreak: 0,
    marketCloseExits: 0,
    targetExits: 0,
    stopLossExits: 0,
    totalCharges: 0,
    netProfitAfterCharges: 0,
    chargesAsPercentOfGrossProfit: 0,
  };
  const summaryItems: Array<[string, string | number]> = [
    ['Total Trades', summary.totalTrades || 0],
    ['Winning Trades', summary.winningTrades || 0],
    ['Losing Trades', summary.losingTrades || 0],
    ['BUY Trades', summary.buyTrades || 0],
    ['SELL Trades', summary.sellTrades || 0],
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
    ['Longest Win Streak', summary.longestWinningStreak || 0],
    ['Longest Loss Streak', summary.longestLosingStreak || 0],
    ['Market Close Exits', summary.marketCloseExits || 0],
    ['Target Exits', summary.targetExits || 0],
    ['Stop Loss Exits', summary.stopLossExits || 0],
    ['— Transaction —', '—'],
    ['Total Turnover', n(reportData?.transactionAnalytics?.totalTurnover || 0)],
    ['Avg Turnover/Trade', n(reportData?.transactionAnalytics?.averageTurnover || 0)],
    ['Largest Trade Value', n(reportData?.transactionAnalytics?.largestTradeValue || 0)],
    ['Smallest Trade Value', n(reportData?.transactionAnalytics?.smallestTradeValue || 0)],
  ];

  const columns = [
    { key: 'entryTime', label: 'Entry Time', sortable: true, format: (v: any) => new Date(v).toLocaleString() },
    { key: 'exitTime', label: 'Exit Time', format: (v: any) => v ? new Date(v).toLocaleString() : '-' },
    { key: 'symbol', label: 'Stock', format: (v: any) => symbolLabelsQuery.data?.[v] || getFallbackSymbolLabel(v) },
    { key: 'instrumentType', label: 'Type' },
    { key: 'inputQuantity', label: 'Input Qty', align: 'right' as const },
    { key: 'lots', label: 'Lots', align: 'right' as const, format: (v: any) => v ?? '-' },
    { key: 'lotSize', label: 'Lot Size', align: 'right' as const, format: (v: any) => v ?? '-' },
    { key: 'actualQuantity', label: 'Actual Qty', align: 'right' as const },
    { key: 'buyTrade', label: 'Buy Entry', align: 'right' as const, format: (v: any) => n(v?.entryPrice) },
    { key: 'buyTrade', label: 'Buy Exit', align: 'right' as const, format: (v: any) => v?.exitPrice ? n(v.exitPrice) : '-' },
    { key: 'sellTrade', label: 'Sell Entry', align: 'right' as const, format: (v: any) => n(v?.entryPrice) },
    { key: 'sellTrade', label: 'Sell Exit', align: 'right' as const, format: (v: any) => v?.exitPrice ? n(v.exitPrice) : '-' },
    { key: 'buyTrade', label: 'Qty', align: 'right' as const, format: (v: any) => v?.quantity || 0 },
    { key: 'holdingTime', label: 'Hold Time', sortable: true, format: (v: any) => `${n(v)}m` },
    { key: 'profitLoss', label: 'P/L', align: 'right' as const, sortable: true, format: (v: any) => <Typography color={v >= 0 ? 'success.main' : 'error.main'}>{v >= 0 ? '+' : ''}{n(v)}</Typography> },
    { key: 'profitLossPercent', label: 'P/L %', align: 'right' as const, format: (v: any) => <Typography color={v >= 0 ? 'success.main' : 'error.main'}>{v >= 0 ? '+' : ''}{n(v)}%</Typography> },
    { key: 'buyCharges', label: 'Buy Charges', align: 'right' as const, format: (v: any) => n(v) },
    { key: 'sellCharges', label: 'Sell Charges', align: 'right' as const, format: (v: any) => n(v) },
    { key: 'totalCharges', label: 'Charges', align: 'right' as const, format: (v: any) => n(v) },
    { key: 'netProfitAfterCharges', label: 'Net P/L After Charges', align: 'right' as const, format: (v: any) => <Typography color={Number(v) >= 0 ? 'success.main' : 'error.main'}>{Number(v) >= 0 ? '+' : ''}{n(v)}</Typography> },
    { key: 'buyTrade', label: 'Buy Result', format: (v: any) => v?.closeReason || 'ACTIVE' },
    { key: 'sellTrade', label: 'Sell Result', format: (v: any) => v?.closeReason || 'ACTIVE' },
    { key: 'pairCloseReason', label: 'Pair Close Reason' },
    { key: 'status', label: 'Status' },
  ];

  const uniqueSymbols = Array.from(new Set((reportData?.trades || []).map((t: any) => t.symbol)));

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
      <AnalyticsSummary title="Hedged Trading Analytics Dashboard" items={summaryItems} />

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
          <Tab label="Trade History" />
          <Tab label="Stock Analytics" />
          <Tab label="Time Analytics" />
          <Tab label="Exit Analytics" />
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
                    {uniqueSymbols.map((sym: any) => (
                      <MenuItem key={sym} value={sym}>{symbolLabelsQuery.data?.[sym] || getFallbackSymbolLabel(sym)}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
            <AnalyticsTable
              columns={columns}
              data={filteredAndSortedTrades}
              sortField={sortField}
              sortOrder={sortOrder}
              onSort={handleSort}
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 1 && (
        <Card>
          <CardHeader title="Stock Analytics" subheader="Performance by stock symbol" />
          <CardContent>
            {reportData?.stockAnalytics && reportData.stockAnalytics.length > 0 ? (
              <AnalyticsTable
                columns={[
                  { key: 'symbol', label: 'Stock', format: (v: any) => symbolLabelsQuery.data?.[v] || getFallbackSymbolLabel(v) },
                  { key: 'trades', label: 'Trades', align: 'right' as const },
                  { key: 'wins', label: 'Wins', align: 'right' as const },
                  { key: 'losses', label: 'Losses', align: 'right' as const },
                  { key: 'winRate', label: 'Win Rate', align: 'right' as const, format: (v: any) => `${n(v)}%` },
                  { key: 'grossProfit', label: 'Gross Profit', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'grossLoss', label: 'Gross Loss', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'netProfit', label: 'Net Profit', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'averageHoldingTime', label: 'Avg Hold', align: 'right' as const, format: (v: any) => `${n(v)}m` },
                ]}
                data={reportData.stockAnalytics}
                sortField=""
                sortOrder="desc"
                onSort={() => {}}
              />
            ) : (
              <Typography color="textSecondary">No stock analytics data available yet.</Typography>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 2 && (
        <Card>
          <CardHeader title="Time Analytics" subheader="Performance by hour of day" />
          <CardContent>
            {reportData?.timeAnalytics && reportData.timeAnalytics.length > 0 ? (
              <AnalyticsTable
                columns={[
                  { key: 'hourRange', label: 'Hour' },
                  { key: 'trades', label: 'Trades', align: 'right' as const },
                  { key: 'wins', label: 'Wins', align: 'right' as const },
                  { key: 'losses', label: 'Losses', align: 'right' as const },
                  { key: 'winRate', label: 'Win Rate', align: 'right' as const, format: (v: any) => `${n(v)}%` },
                  { key: 'grossProfit', label: 'Gross Profit', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'grossLoss', label: 'Gross Loss', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'netProfit', label: 'Net Profit', align: 'right' as const, format: (v: any) => n(v) },
                ]}
                data={reportData.timeAnalytics}
                sortField=""
                sortOrder="desc"
                onSort={() => {}}
              />
            ) : (
              <Typography color="textSecondary">No time analytics data available yet.</Typography>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 3 && (
        <Card>
          <CardHeader title="Exit Analytics" subheader="Performance by exit reason" />
          <CardContent>
            {reportData?.exitAnalytics && reportData.exitAnalytics.length > 0 ? (
              <AnalyticsTable
                columns={[
                  { key: 'exitReason', label: 'Exit Reason' },
                  { key: 'trades', label: 'Trades', align: 'right' as const },
                  { key: 'wins', label: 'Wins', align: 'right' as const },
                  { key: 'losses', label: 'Losses', align: 'right' as const },
                  { key: 'winRate', label: 'Win Rate', align: 'right' as const, format: (v: any) => `${n(v)}%` },
                  { key: 'grossProfit', label: 'Gross Profit', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'grossLoss', label: 'Gross Loss', align: 'right' as const, format: (v: any) => n(v) },
                  { key: 'netProfit', label: 'Net Profit', align: 'right' as const, format: (v: any) => n(v) },
                ]}
                data={reportData.exitAnalytics}
                sortField=""
                sortOrder="desc"
                onSort={() => {}}
              />
            ) : (
              <Typography color="textSecondary">No exit analytics data available yet.</Typography>
            )}
          </CardContent>
        </Card>
      )}
    </Box>
  );
}

export default Reports;
