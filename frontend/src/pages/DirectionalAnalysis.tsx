import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Card, CardContent, CardHeader, Chip, CircularProgress, Grid, MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import api from '../services/api';
import { getFallbackSymbolLabel, getInstrumentLabelMap } from '../services/instrumentLabels';

const PAGE_SIZE = '25';

function formatDate(value: any) {
  return value ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value)) : '-';
}

function DirectionalAnalysis() {
  const [draft, setDraft] = useState({ symbol: '', decision: '', dateFrom: '', dateTo: '', page: '1', pageSize: PAGE_SIZE });
  const [filters, setFilters] = useState(draft);
  const query = useQuery({ queryKey: ['directional-analysis', filters], queryFn: () => api.getDirectionalAnalysis(filters).then((res) => res.data), staleTime: 30000 });
  const summary = query.data?.summary || { totalAnalyses: 0, buySignals: 0, sellSignals: 0, waitSignals: 0, averageConfidence: 0 };
  const items = query.data?.items || [];
  const symbols = useMemo(() => Array.from(new Set(items.map((item: any) => item.symbol).filter(Boolean))), [items]);
  const labelsQuery = useQuery({ queryKey: ['directional-analysis-labels', symbols], queryFn: () => getInstrumentLabelMap(symbols), enabled: symbols.length > 0, staleTime: 5 * 60 * 1000 });

  const update = (field: string) => (event: any) => setDraft({ ...draft, [field]: event.target.value });
  const getSymbolLabel = (symbol: string) => labelsQuery.data?.[symbol] || getFallbackSymbolLabel(symbol);

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card><CardHeader title="Directional Analysis" /><CardContent><Grid container spacing={2}>
          <Grid item xs={12} md={3}><TextField fullWidth label="Symbol" value={draft.symbol} onChange={update('symbol')} /></Grid>
          <Grid item xs={12} md={2}><TextField fullWidth select label="Decision" value={draft.decision} onChange={update('decision')}><MenuItem value="">All</MenuItem><MenuItem value="BUY">BUY</MenuItem><MenuItem value="SELL">SELL</MenuItem><MenuItem value="WAIT">WAIT</MenuItem></TextField></Grid>
          <Grid item xs={12} md={2}><TextField fullWidth type="date" label="Date From" InputLabelProps={{ shrink: true }} value={draft.dateFrom} onChange={update('dateFrom')} /></Grid>
          <Grid item xs={12} md={2}><TextField fullWidth type="date" label="Date To" InputLabelProps={{ shrink: true }} value={draft.dateTo} onChange={update('dateTo')} /></Grid>
          <Grid item xs={12} md={3}><Box display="flex" gap={1}><Button variant="contained" onClick={() => setFilters({ ...draft, page: '1' })}>Search</Button><Button variant="outlined" onClick={() => { const next = { symbol: '', decision: '', dateFrom: '', dateTo: '', page: '1', pageSize: PAGE_SIZE }; setDraft(next); setFilters(next); }}>Reset</Button></Box></Grid>
        </Grid></CardContent></Card>
      </Grid>
      {[['Total', summary.totalAnalyses], ['BUY', summary.buySignals], ['SELL', summary.sellSignals], ['WAIT', summary.waitSignals], ['Average Confidence', `${Number(summary.averageConfidence || 0).toFixed(2)}%`]].map(([label, value]) => <Grid item xs={12} md={2.4} key={label}><Card><CardContent><Typography color="textSecondary">{label}</Typography><Typography variant="h5">{value}</Typography></CardContent></Card></Grid>)}
      <Grid item xs={12}><Card><CardContent>{query.isLoading ? <Box display="flex" justifyContent="center"><CircularProgress /></Box> : <TableContainer component={Paper}><Table><TableHead><TableRow><TableCell>Time</TableCell><TableCell>Symbol</TableCell><TableCell>Decision</TableCell><TableCell>Confidence</TableCell><TableCell>Risk</TableCell><TableCell>SLx</TableCell><TableCell>TPx</TableCell><TableCell>Reason</TableCell></TableRow></TableHead><TableBody>{items.map((item: any) => <TableRow key={item._id}><TableCell>{formatDate(item.createdAt)}</TableCell><TableCell>{getSymbolLabel(item.symbol)}</TableCell><TableCell><Chip label={item.decision} color={item.decision === 'BUY' ? 'success' : item.decision === 'SELL' ? 'error' : 'default'} /></TableCell><TableCell>{item.confidence}%</TableCell><TableCell>{item.riskProfile || '-'}</TableCell><TableCell>{item.stopLossMultiplier || '-'}</TableCell><TableCell>{item.targetMultiplier || '-'}</TableCell><TableCell>{item.reason}</TableCell></TableRow>)}</TableBody></Table></TableContainer>}</CardContent></Card></Grid>
    </Grid>
  );
}

export default DirectionalAnalysis;
