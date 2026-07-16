import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Autocomplete, Button, Card, CardContent, CardHeader, Chip, CircularProgress, FormControlLabel, Grid, Switch, TextField } from '@mui/material';
import api from '../services/api';
import { InstrumentOption, searchInstruments, getInstrumentOptionLabel, resolveInstruments } from '../services/instrumentLabels';

export default function DirectionalSettings() {
  const { data, isLoading, refetch } = useQuery({ queryKey: ['directional-settings'], queryFn: () => api.getDirectionalSettings().then((res) => res.data) });
  const [form, setForm] = useState<any>({ enabled: true, watchlist: [], quantity: 1, derivativeLots: 1, analysisIntervalMinutes: 10, minimumAIConfidence: 60, autoTrade: true, autoExtension: true, extensionTriggerPercent: 80, autoSquareOffTime: '14:55' });
  const [selected, setSelected] = useState<InstrumentOption[]>([]);
  const [search, setSearch] = useState('');
  const searchQuery = useQuery({ queryKey: ['directional-instrument-search', search], queryFn: () => searchInstruments(search), enabled: search.trim().length >= 2 });
  const mutation = useMutation({ mutationFn: (payload: any) => api.updateDirectionalSettings(payload), onSuccess: () => refetch() });

  const watchlistQuery = useQuery({
    queryKey: ['directional-watchlist-instruments', data?.watchlist],
    queryFn: () => resolveInstruments(data?.watchlist || []),
    enabled: Boolean(data?.watchlist?.length),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (data) {
      setForm(data);
      if (data.watchlist?.length) {
        const resolved = data.watchlist.map((symbol: string) => 
          watchlistQuery.data?.find((inst) => inst.instrumentKey === symbol) || {
            instrumentKey: symbol,
            tradingSymbol: symbol.split('|').pop() || symbol,
            displayName: symbol,
            exchange: symbol.split('|')[0] || ''
          }
        );
        setSelected(resolved);
      } else {
        setSelected([]);
      }
    }
  }, [data, watchlistQuery.data]);

  if (isLoading) return <CircularProgress />;
  const options = [...selected, ...(searchQuery.data || [])].filter((item, index, list) => list.findIndex((candidate) => candidate.instrumentKey === item.instrumentKey) === index);
  const hasDerivativeSelection = selected.some((instrument) => instrument.isDerivative);

  return (
    <Card>
      <CardHeader title="AI Directional Settings" />
      <CardContent>
        {mutation.isSuccess && <Alert severity="success" sx={{ mb: 2 }}>Saved</Alert>}
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <Autocomplete multiple options={options} value={selected} filterOptions={(x) => x} getOptionLabel={getInstrumentOptionLabel} isOptionEqualToValue={(a, b) => a.instrumentKey === b.instrumentKey} onInputChange={(_, value) => setSearch(value)} onChange={(_, value) => { setSelected(value); setForm({ ...form, watchlist: value.map((item) => item.instrumentKey), selectedSymbol: value[0]?.instrumentKey || '' }); }} renderTags={(value, getTagProps) => value.map((option, index) => <Chip label={option.tradingSymbol} {...getTagProps({ index })} key={option.instrumentKey} />)} renderInput={(params) => <TextField {...params} label="Directional Watchlist" />} />
          </Grid>
          <Grid item xs={12} md={6}><TextField fullWidth type="number" label="Equity Quantity (Shares)" helperText="Shares used for equity instruments." value={form.quantity} onChange={(event) => setForm({ ...form, quantity: Number(event.target.value) })} /></Grid>
          {hasDerivativeSelection && <Grid item xs={12} md={6}><TextField fullWidth type="number" label="Derivative Lots" helperText="Lots for futures/options. Actual qty = Lots × Lot Size." value={form.derivativeLots ?? 1} onChange={(event) => setForm({ ...form, derivativeLots: Number(event.target.value) })} /></Grid>}
          <Grid item xs={12} md={6}><TextField fullWidth type="number" label="Analysis Interval Minutes" value={form.analysisIntervalMinutes} onChange={(event) => setForm({ ...form, analysisIntervalMinutes: Number(event.target.value) })} /></Grid>
          <Grid item xs={12} md={6}><TextField fullWidth type="number" label="Minimum AI Confidence" value={form.minimumAIConfidence} onChange={(event) => setForm({ ...form, minimumAIConfidence: Number(event.target.value) })} /></Grid>
          <Grid item xs={12} md={6}><TextField fullWidth type="number" label="Extension Trigger %" value={form.extensionTriggerPercent} onChange={(event) => setForm({ ...form, extensionTriggerPercent: Number(event.target.value) })} /></Grid>
          <Grid item xs={12} md={6}><TextField fullWidth type="time" label="Auto Square-off Time" InputLabelProps={{ shrink: true }} value={form.autoSquareOffTime} onChange={(event) => setForm({ ...form, autoSquareOffTime: event.target.value })} /></Grid>
          <Grid item xs={12} md={6}><FormControlLabel control={<Switch checked={Boolean(form.enabled)} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} />} label="Enabled" /></Grid>
          <Grid item xs={12} md={6}><FormControlLabel control={<Switch checked={Boolean(form.autoTrade)} onChange={(event) => setForm({ ...form, autoTrade: event.target.checked })} />} label="Auto Trade" /></Grid>
          <Grid item xs={12} md={6}><FormControlLabel control={<Switch checked={Boolean(form.autoExtension)} onChange={(event) => setForm({ ...form, autoExtension: event.target.checked })} />} label="Auto Extension" /></Grid>
          <Grid item xs={12}><Button variant="contained" onClick={() => mutation.mutate(form)}>Save</Button></Grid>
        </Grid>
      </CardContent>
    </Card>
  );
}
