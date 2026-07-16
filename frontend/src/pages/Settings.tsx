import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Autocomplete,
  Card,
  CardContent,
  CardHeader,
  TextField,
  Button,
  Box,
  Grid,
  Typography,
  Alert,
  CircularProgress,
  Chip,
} from '@mui/material';
import { useState, useEffect } from 'react';
import api from '../services/api';
import { searchInstruments, resolveInstruments } from '../services/instrumentLabels';

interface InstrumentOption {
  instrumentKey: string;
  tradingSymbol: string;
  displayName: string;
  exchange: string;
  instrumentType?: string;
  lotSize?: number;
  isDerivative?: boolean;
}

const MAX_WATCHLIST_SIZE = 25;

function getInstrumentLabel(option: InstrumentOption): string {
  const type = option.instrumentType ? ` (${option.instrumentType})` : '';
  return `${option.tradingSymbol}${type} - ${option.displayName}`;
}

function createInstrumentFallback(instrumentKey: string): InstrumentOption {
  return {
    instrumentKey,
    tradingSymbol: instrumentKey.split('|').pop() || instrumentKey,
    displayName: instrumentKey,
    exchange: instrumentKey.split('|')[0] || '',
  };
}

function Settings() {
  const { data: settings, isLoading, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.getSettings().then((res) => res.data),
  });

  const [formData, setFormData] = useState({
    selectedStock: '',
    watchlist: [] as string[],
    quantity: 1,
    derivativeLots: 1,
    buySLPercent: 1,
    buyTargetPercent: 3,
    sellSLPercent: 1,
    sellTargetPercent: 3,
    aiAnalysisIntervalMinutes: 15,
  });
  const [stockSearch, setStockSearch] = useState('');
  const [debouncedStockSearch, setDebouncedStockSearch] = useState('');
  const [selectedInstruments, setSelectedInstruments] = useState<InstrumentOption[]>([]);

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedStockSearch(stockSearch.trim());
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [stockSearch]);

  const instrumentSearchQuery = useQuery({
    queryKey: ['instrument-search', debouncedStockSearch],
    queryFn: () => searchInstruments(debouncedStockSearch),
    enabled: debouncedStockSearch.length >= 2,
    staleTime: 5 * 60 * 1000,
  });

  const savedInstrumentQuery = useQuery({
    queryKey: ['instrument-resolve-selected', settings?.watchlist],
    queryFn: () => resolveInstruments(settings?.watchlist || []),
    enabled: Boolean(settings?.watchlist?.length),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!settings?.watchlist?.length) {
      setSelectedInstruments([]);
      return;
    }

    const resolvedInstruments = settings.watchlist.map((symbol: string) => (
      savedInstrumentQuery.data?.find((instrument) => instrument.instrumentKey === symbol) || createInstrumentFallback(symbol)
    ));
    setSelectedInstruments(resolvedInstruments);
  }, [savedInstrumentQuery.data, settings?.watchlist]);

  const updateMutation = useMutation({
    mutationFn: (data: typeof formData) => api.updateSettings(data),
    onSuccess: () => {
      refetch();
    },
  });

  const handleChange = (field: string) => (event: any) => {
    setFormData({
      ...formData,
      [field]: field.includes('Percent') || field.includes('quantity') || field.includes('Interval') || field === 'derivativeLots'
        ? parseFloat(event.target.value)
        : event.target.value,
    });
  };

  const handleSubmit = () => {
    updateMutation.mutate(formData);
  };

  const instrumentOptions = [
    ...selectedInstruments,
    ...(instrumentSearchQuery.data || []),
  ].filter((instrument, index, instruments) => (
    instruments.findIndex((item) => item.instrumentKey === instrument.instrumentKey) === index
  ));
  const hasDerivativeSelection = selectedInstruments.some((instrument) => instrument.isDerivative);

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Application Settings" />
          <CardContent>
            {updateMutation.isSuccess && (
              <Alert severity="success" sx={{ marginBottom: 2 }}>
                Settings updated successfully
              </Alert>
            )}
            {updateMutation.isError && (
              <Alert severity="error" sx={{ marginBottom: 2 }}>
                Failed to update settings
              </Alert>
            )}

            <Grid container spacing={2}>
              {/* Market Settings */}
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom>
                  Market Settings
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  multiple
                  fullWidth
                  filterOptions={(options) => options}
                  getOptionLabel={getInstrumentLabel}
                  isOptionEqualToValue={(option, value) => option.instrumentKey === value.instrumentKey}
                  loading={instrumentSearchQuery.isFetching || savedInstrumentQuery.isFetching}
                  noOptionsText={formData.watchlist.length >= MAX_WATCHLIST_SIZE ? `Maximum ${MAX_WATCHLIST_SIZE} stocks selected` : debouncedStockSearch.length < 2 ? 'Type at least 2 characters' : 'No instruments found'}
                  options={formData.watchlist.length >= MAX_WATCHLIST_SIZE ? [] : instrumentOptions}
                  value={selectedInstruments}
                  inputValue={stockSearch}
                  onInputChange={(_, value, reason) => {
                    if (reason !== 'reset') {
                      setStockSearch(value);
                    }
                  }}
                  onChange={(_, value) => {
                    const nextInstruments = value.slice(0, MAX_WATCHLIST_SIZE);
                    const nextWatchlist = nextInstruments.map((instrument) => instrument.instrumentKey);
                    setSelectedInstruments(nextInstruments);
                    setFormData({
                      ...formData,
                      selectedStock: nextWatchlist[0] || '',
                      watchlist: nextWatchlist,
                    });
                  }}
                  renderTags={(value, getTagProps) => value.map((option, index) => (
                    <Chip
                      label={option.tradingSymbol}
                      {...getTagProps({ index })}
                      key={option.instrumentKey}
                    />
                  ))}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label={`Watchlist (Maximum ${MAX_WATCHLIST_SIZE} Stocks)`}
                      placeholder="Search stock, e.g. SBI"
                      required
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Equity Quantity (Shares)"
                  helperText="Number of shares for equity instruments."
                  value={formData.quantity}
                  onChange={handleChange('quantity')}
                  inputProps={{ step: 1, min: 1 }}
                />
              </Grid>
              {hasDerivativeSelection && (
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Derivative Lots"
                    helperText="Number of lots for futures/options. Actual qty = Lots × Lot Size."
                    value={formData.derivativeLots}
                    onChange={handleChange('derivativeLots')}
                    inputProps={{ step: 1, min: 1 }}
                  />
                </Grid>
              )}

              {/* BUY Trade Settings */}
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom sx={{ marginTop: 2 }}>
                  BUY Trade Settings
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Stop Loss %"
                  value={formData.buySLPercent}
                  onChange={handleChange('buySLPercent')}
                  inputProps={{ step: 0.1, min: 0.1, max: 10 }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Target %"
                  value={formData.buyTargetPercent}
                  onChange={handleChange('buyTargetPercent')}
                  inputProps={{ step: 0.1, min: 0.1, max: 20 }}
                />
              </Grid>

              {/* SELL Trade Settings */}
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom sx={{ marginTop: 2 }}>
                  SELL Trade Settings
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Stop Loss %"
                  value={formData.sellSLPercent}
                  onChange={handleChange('sellSLPercent')}
                  inputProps={{ step: 0.1, min: 0.1, max: 10 }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Target %"
                  value={formData.sellTargetPercent}
                  onChange={handleChange('sellTargetPercent')}
                  inputProps={{ step: 0.1, min: 0.1, max: 20 }}
                />
              </Grid>

              {/* AI Settings */}
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom sx={{ marginTop: 2 }}>
                  AI Analysis Settings
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Analysis Interval (minutes)"
                  value={formData.aiAnalysisIntervalMinutes}
                  onChange={handleChange('aiAnalysisIntervalMinutes')}
                  inputProps={{ step: 1, min: 1, max: 60 }}
                />
              </Grid>

              {/* Submit Button */}
              <Grid item xs={12}>
                <Box display="flex" gap={2} sx={{ marginTop: 2 }}>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={handleSubmit}
                    disabled={updateMutation.isPending || formData.watchlist.length === 0}
                  >
                    {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => setFormData(settings)}
                    disabled={updateMutation.isPending}
                  >
                    Reset
                  </Button>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Information */}
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Settings Information" />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Typography variant="body2" color="textSecondary">
                  <strong>Market Settings:</strong> Configure which stock to trade and the quantity of shares for each trade.
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="textSecondary">
                  <strong>Trade Settings:</strong> Set stop loss and target profit percentages for both BUY and SELL trades.
                  When the strategy triggers, both trades will use these settings.
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="textSecondary">
                  <strong>AI Analysis Settings:</strong> Configure how often the AI should analyze market conditions.
                  Default is every 15 minutes. While a trade pair is active, AI will not search for new opportunities.
                </Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

export default Settings;
