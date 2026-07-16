import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Autocomplete,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  CircularProgress,
  Grid,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Paper,
} from '@mui/material';
import api from '../services/api';
import { InstrumentOption, getInstrumentOptionLabel, searchInstruments } from '../services/instrumentLabels';

const timeframeOptions = ['1 minutes', '5 minutes', '15 minutes', '30 minutes', '1 hours', '1 days'];
const periodOptions = [7, 30, 90, 180];

function StrategyResearch() {
  const [stock, setStock] = useState('');
  const [selectedInstrument, setSelectedInstrument] = useState<InstrumentOption | null>(null);
  const [stockSearch, setStockSearch] = useState('');
  const [debouncedStockSearch, setDebouncedStockSearch] = useState('');
  const [timeframe, setTimeframe] = useState('1 days');
  const [historicalPeriodDays, setHistoricalPeriodDays] = useState(30);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedStockSearch(stockSearch.trim());
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [stockSearch]);

  const instrumentSearchQuery = useQuery({
    queryKey: ['strategy-research-instrument-search', debouncedStockSearch],
    queryFn: () => searchInstruments(debouncedStockSearch),
    enabled: debouncedStockSearch.length >= 2,
    staleTime: 5 * 60 * 1000,
  });

  const researchMutation = useMutation({
    mutationFn: () => api.runStrategyResearch({
      stock,
      timeframe,
      historicalPeriodDays,
      symbolName: selectedInstrument ? selectedInstrument.tradingSymbol : undefined,
    }).then((response) => response.data),
  });

  const backtests = researchMutation.data?.backtests || [];

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="AI Strategy Research" subheader="Generate and backtest multiple historical strategies without touching live trading." />
          <CardContent>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={4}>
                <Autocomplete
                  fullWidth
                  filterOptions={(options) => options}
                  getOptionLabel={getInstrumentOptionLabel}
                  isOptionEqualToValue={(option, value) => option.instrumentKey === value.instrumentKey}
                  loading={instrumentSearchQuery.isFetching}
                  noOptionsText={debouncedStockSearch.length < 2 ? 'Type at least 2 characters' : 'No instruments found'}
                  options={instrumentSearchQuery.data || []}
                  value={selectedInstrument}
                  inputValue={stockSearch}
                  onInputChange={(_, value, reason) => {
                    if (reason !== 'reset') {
                      setStockSearch(value);
                    }
                  }}
                  onChange={(_, value) => {
                    setSelectedInstrument(value);
                    setStock(value?.instrumentKey || '');
                    setStockSearch(value ? getInstrumentOptionLabel(value) : '');
                  }}
                  renderInput={(params) => (
                    <TextField {...params} label="Stock" placeholder="Search stock, e.g. SBI" required />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField fullWidth select label="Timeframe" value={timeframe} onChange={(event) => setTimeframe(event.target.value)}>
                  {timeframeOptions.map((option) => (
                    <MenuItem key={option} value={option}>{option}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField fullWidth select label="Historical Period" value={historicalPeriodDays} onChange={(event) => setHistoricalPeriodDays(Number(event.target.value))}>
                  {periodOptions.map((days) => (
                    <MenuItem key={days} value={days}>{days} Days</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} md={2}>
                <Button fullWidth variant="contained" disabled={!stock || researchMutation.isPending} onClick={() => researchMutation.mutate()}>
                  {researchMutation.isPending ? <CircularProgress size={22} /> : 'Run Research'}
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {researchMutation.isError && (
        <Grid item xs={12}>
          <Alert severity="error">{researchMutation.error instanceof Error ? researchMutation.error.message : 'Research failed'}</Alert>
        </Grid>
      )}

      {backtests.length > 0 && (
        <Grid item xs={12}>
          <Card>
            <CardHeader title="Ranked Strategies" subheader={`Job ${researchMutation.data?.job?.jobId || ''}`} />
            <CardContent>
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Strategy</TableCell>
                      <TableCell>Trades</TableCell>
                      <TableCell>Grade</TableCell>
                      <TableCell>Score</TableCell>
                      <TableCell>Win Rate</TableCell>
                      <TableCell>Profit Factor</TableCell>
                      <TableCell>Net P&L</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {backtests.map((backtest: any) => {
                      const strategy = researchMutation.data?.strategies?.find((item: any) => item.strategyId === backtest.strategyId);
                      return (
                        <TableRow key={backtest.strategyId}>
                          <TableCell>
                            <Typography fontWeight={600}>{strategy?.name || backtest.strategyId}</Typography>
                            <Typography variant="caption" color="text.secondary">{strategy?.type}</Typography>
                          </TableCell>
                          <TableCell>{backtest.metrics?.totalTrades || 0}</TableCell>
                          <TableCell><Chip label={backtest.grade} color={backtest.grade?.startsWith('A') ? 'success' : 'default'} /></TableCell>
                          <TableCell>{backtest.overallScore}</TableCell>
                          <TableCell>{backtest.metrics?.winRate || 0}%</TableCell>
                          <TableCell>{backtest.metrics?.profitFactor ?? 'N/A'}</TableCell>
                          <TableCell>{Number((backtest.metrics?.netProfit || 0) - (backtest.metrics?.netLoss || 0)).toFixed(2)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>
      )}

    </Grid>
  );
}

export default StrategyResearch;