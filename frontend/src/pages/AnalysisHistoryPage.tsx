import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const PAGE_SIZE = '25';

interface AnalysisHistoryResponse {
  totalRecords: number;
  totalPages: number;
  currentPage: number;
  summary: {
    totalAnalyses: number;
    yesPredictions: number;
    noPredictions: number;
    yesPercentage: number;
    averageConfidence: number;
    averageTrendStrength: number;
    averageWhipsawProbability: number;
  };
  items: any[];
}

interface AnalysisFilters {
  symbol: string;
  dateFrom: string;
  dateTo: string;
  decision: string;
  page: string;
  pageSize: string;
}

async function fetchAnalysisHistory(filters: AnalysisFilters): Promise<AnalysisHistoryResponse> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });

  const response = await fetch(`${API_BASE_URL}/ai-analysis/history?${params.toString()}`);
  if (!response.ok) {
    throw new Error('Failed to load analysis history');
  }

  return response.json();
}

function formatPercent(value: number | undefined): string {
  return `${Number(value || 0).toFixed(2)}%`;
}

function formatIstDateTime(value: string | number | Date | null | undefined): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function getFallbackSymbolLabel(symbol: string): string {
  return symbol?.includes('|') ? symbol.split('|').pop() || symbol : symbol;
}

async function searchInstrumentLabel(symbol: string): Promise<[string, string]> {
  const response = await fetch(`${API_BASE_URL}/market/search?query=${encodeURIComponent(symbol)}`);
  if (!response.ok) {
    return [symbol, getFallbackSymbolLabel(symbol)];
  }

  const instruments = await response.json();
  const matchedInstrument = Array.isArray(instruments)
    ? instruments.find((instrument) => instrument.instrumentKey === symbol) || instruments[0]
    : null;

  return [symbol, matchedInstrument?.tradingSymbol || getFallbackSymbolLabel(symbol)];
}

function AnalysisHistoryPage() {
  const [draftFilters, setDraftFilters] = useState<AnalysisFilters>({
    symbol: '',
    dateFrom: '',
    dateTo: '',
    decision: '',
    page: '1',
    pageSize: PAGE_SIZE,
  });
  const [appliedFilters, setAppliedFilters] = useState<AnalysisFilters>(draftFilters);
  const [selectedAnalysis, setSelectedAnalysis] = useState<any | null>(null);

  const historyQuery = useQuery({
    queryKey: ['ai-analysis-history-page', appliedFilters],
    queryFn: () => fetchAnalysisHistory(appliedFilters),
    staleTime: 30000,
  });

  const items = historyQuery.data?.items || [];
  const summary = historyQuery.data?.summary || {
    totalAnalyses: 0,
    yesPredictions: 0,
    noPredictions: 0,
    yesPercentage: 0,
    averageConfidence: 0,
    averageTrendStrength: 0,
    averageWhipsawProbability: 0,
  };
  const stockOptions = useMemo(() => {
    return Array.from(new Set(items.map((item) => item.symbol).filter(Boolean))).sort();
  }, [items]);

  const symbolLabelsQuery = useQuery({
    queryKey: ['analysis-history-symbol-labels', stockOptions],
    queryFn: async () => Object.fromEntries(await Promise.all(stockOptions.map(searchInstrumentLabel))),
    enabled: stockOptions.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const getSymbolLabel = (symbol: string): string => (
    symbolLabelsQuery.data?.[symbol] || getFallbackSymbolLabel(symbol)
  );

  const updateDraftFilter = (field: keyof AnalysisFilters) => (event: any) => {
    setDraftFilters({
      ...draftFilters,
      [field]: event.target.value,
    });
  };

  const applySearch = () => {
    setAppliedFilters({
      ...draftFilters,
      page: '1',
      pageSize: PAGE_SIZE,
    });
  };

  const resetFilters = () => {
    const nextFilters = {
      symbol: '',
      dateFrom: '',
      dateTo: '',
      decision: '',
      page: '1',
      pageSize: PAGE_SIZE,
    };
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
  };

  const goToPage = (page: number) => {
    const nextFilters = {
      ...appliedFilters,
      page: `${page}`,
      pageSize: PAGE_SIZE,
    };
    setAppliedFilters(nextFilters);
    setDraftFilters({ ...draftFilters, page: `${page}` });
  };

  const marketSnapshot = selectedAnalysis?.marketSnapshot || selectedAnalysis?.marketSummary || {};

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Analysis History" />
          <CardContent>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={3}>
                <TextField fullWidth select label="Stock" value={draftFilters.symbol} onChange={updateDraftFilter('symbol')}>
                  <MenuItem value="">All</MenuItem>
                  {stockOptions.map((symbol) => (
                    <MenuItem value={symbol} key={symbol}>{getSymbolLabel(symbol)}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField fullWidth type="date" label="Date From" InputLabelProps={{ shrink: true }} value={draftFilters.dateFrom} onChange={updateDraftFilter('dateFrom')} />
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField fullWidth type="date" label="Date To" InputLabelProps={{ shrink: true }} value={draftFilters.dateTo} onChange={updateDraftFilter('dateTo')} />
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField fullWidth select label="Decision" value={draftFilters.decision} onChange={updateDraftFilter('decision')}>
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="YES">YES</MenuItem>
                  <MenuItem value="NO">NO</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} md={3}>
                <Box display="flex" gap={1}>
                  <Button variant="contained" onClick={applySearch}>Search</Button>
                  <Button variant="outlined" onClick={resetFilters}>Reset</Button>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      <Grid item xs={12}>
        <Grid container spacing={2}>
          {[
            ['Total Analyses', summary.totalAnalyses],
            ['YES Predictions', summary.yesPredictions],
            ['NO Predictions', summary.noPredictions],
            ['YES %', formatPercent(summary.yesPercentage)],
            ['Average Confidence', formatPercent(summary.averageConfidence)],
            ['Average Trend Strength', formatPercent(summary.averageTrendStrength)],
            ['Average Whipsaw', formatPercent(summary.averageWhipsawProbability)],
          ].map(([label, value]) => (
            <Grid item xs={12} sm={6} md={3} key={label}>
              <Card>
                <CardContent>
                  <Typography color="textSecondary">{label}</Typography>
                  <Typography variant="h5">{value}</Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Grid>

      <Grid item xs={12}>
        <Card>
          <CardContent>
            {historyQuery.isLoading ? (
              <Box display="flex" justifyContent="center" minHeight="240px" alignItems="center">
                <CircularProgress />
              </Box>
            ) : (
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Date Time</TableCell>
                      <TableCell>Stock</TableCell>
                      <TableCell>Decision</TableCell>
                      <TableCell align="right">Confidence</TableCell>
                      <TableCell align="right">Trend</TableCell>
                      <TableCell align="right">Whipsaw</TableCell>
                      <TableCell align="right">Expected Move %</TableCell>
                      <TableCell>Reason</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((analysis) => (
                      <TableRow key={analysis._id} hover onClick={() => setSelectedAnalysis(analysis)} sx={{ cursor: 'pointer' }}>
                        <TableCell>{formatIstDateTime(analysis.timestamp)}</TableCell>
                        <TableCell>{getSymbolLabel(analysis.symbol)}</TableCell>
                        <TableCell>
                          <Chip label={analysis.decision} color={analysis.decision === 'YES' ? 'success' : 'default'} size="small" />
                        </TableCell>
                        <TableCell align="right">{analysis.confidence}%</TableCell>
                        <TableCell align="right">{analysis.trendStrength}%</TableCell>
                        <TableCell align="right">{analysis.whipsawProbability}%</TableCell>
                        <TableCell align="right">{analysis.expectedMovePercent ?? 0}%</TableCell>
                        <TableCell>{analysis.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            <Box display="flex" justifyContent="space-between" alignItems="center" marginTop={2}>
              <Typography color="textSecondary">
                Page {historyQuery.data?.currentPage || 1} of {historyQuery.data?.totalPages || 0}
              </Typography>
              <Box display="flex" gap={1}>
                <Button disabled={Number(appliedFilters.page) <= 1} onClick={() => goToPage(Number(appliedFilters.page) - 1)}>Previous</Button>
                <Button disabled={Number(appliedFilters.page) >= (historyQuery.data?.totalPages || 0)} onClick={() => goToPage(Number(appliedFilters.page) + 1)}>Next</Button>
              </Box>
            </Box>
          </CardContent>
        </Card>
      </Grid>

      <Dialog open={Boolean(selectedAnalysis)} onClose={() => setSelectedAnalysis(null)} maxWidth="md" fullWidth>
        <DialogTitle>Analysis Details</DialogTitle>
        <DialogContent>
          <Typography variant="h6" gutterBottom>Market Snapshot</Typography>
          <Grid container spacing={2}>
            {[
              ['Price', marketSnapshot.price],
              ['EMA20', marketSnapshot.ema20],
              ['EMA50', marketSnapshot.ema50],
              ['RSI14', marketSnapshot.rsi14],
              ['MACD', marketSnapshot.macd],
              ['ADX14', marketSnapshot.adx14],
              ['VWAP', marketSnapshot.vwap],
              ['ATR14', marketSnapshot.atr14],
              ['Average Volume', marketSnapshot.averageVolume],
              ['Average Candle Size', marketSnapshot.averageCandleSize],
              ['Upper Wick %', marketSnapshot.upperWickPercent],
              ['Lower Wick %', marketSnapshot.lowerWickPercent],
            ].map(([label, value]) => (
              <Grid item xs={12} sm={6} md={4} key={label}>
                <Typography color="textSecondary">{label}</Typography>
                <Typography>{value ?? '-'}</Typography>
              </Grid>
            ))}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>OpenAI Response</Typography>
              <Box component="pre" sx={{ whiteSpace: 'pre-wrap', backgroundColor: '#111', padding: 2, borderRadius: 1 }}>
                {selectedAnalysis?.openAIResponse || '-'}
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
      </Dialog>
    </Grid>
  );
}

export default AnalysisHistoryPage;