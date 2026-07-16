import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Grid, MenuItem, TextField } from '@mui/material';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api';
import { getInstrumentLabelMap } from '../services/instrumentLabels';

function StrategyEvolution() {
  const [stock, setStock] = useState('');
  const libraryQuery = useQuery({
    queryKey: ['strategy-library-for-evolution'],
    queryFn: () => api.getStrategyLibrary({}).then((response) => response.data),
  });
  const stocks = Array.from(new Set((libraryQuery.data || []).map((item: any) => item.stock).filter(Boolean)));
  const labelQuery = useQuery({
    queryKey: ['strategy-evolution-labels', stocks],
    queryFn: () => getInstrumentLabelMap(stocks.map(String)),
    enabled: stocks.length > 0,
    staleTime: 5 * 60 * 1000,
  });
  const evolutionQuery = useQuery({
    queryKey: ['strategy-evolution', stock],
    queryFn: () => api.getStrategyEvolution(stock).then((response) => response.data),
    enabled: Boolean(stock),
  });
  const chartData = (evolutionQuery.data || []).map((item: any) => ({
    date: new Date(item.generatedDate).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
    score: item.overallScore,
    grade: item.grade,
    status: item.status,
  }));

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Strategy Evolution" />
          <CardContent>
            <TextField fullWidth select label="Stock" value={stock} onChange={(event) => setStock(event.target.value)}>
              {stocks.map((symbol) => <MenuItem key={String(symbol)} value={String(symbol)}>{labelQuery.data?.[String(symbol)] || String(symbol)}</MenuItem>)}
            </TextField>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Score Over Time" />
          <CardContent sx={{ height: 360 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Line type="monotone" dataKey="score" stroke="#4caf50" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

export default StrategyEvolution;