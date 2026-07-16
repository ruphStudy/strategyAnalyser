import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Card, CardContent, CardHeader, Grid, MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import api from '../services/api';
import { getInstrumentLabelMap } from '../services/instrumentLabels';

function BacktestReport() {
  const [strategyId, setStrategyId] = useState('');
  const libraryQuery = useQuery({
    queryKey: ['strategy-library-for-backtest'],
    queryFn: () => api.getStrategyLibrary({}).then((response) => response.data),
  });
  const symbols = Array.from(new Set((libraryQuery.data || []).map((item: any) => item.stock).filter(Boolean)));
  const labelQuery = useQuery({
    queryKey: ['strategy-backtest-labels', symbols],
    queryFn: () => getInstrumentLabelMap(symbols),
    enabled: symbols.length > 0,
    staleTime: 5 * 60 * 1000,
  });
  const reportQuery = useQuery({
    queryKey: ['strategy-backtest-report', strategyId],
    queryFn: () => api.getStrategyBacktestReport(strategyId).then((response) => response.data),
    enabled: Boolean(strategyId),
  });

  const metrics = reportQuery.data?.metrics;

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Backtest Report" />
          <CardContent>
            <TextField fullWidth select label="Strategy" value={strategyId} onChange={(event) => setStrategyId(event.target.value)}>
              {(libraryQuery.data || []).map((item: any) => (
                <MenuItem key={item.strategyId} value={item.strategyId}>{item.completeStrategy?.strategyName} | {item.symbolName || labelQuery.data?.[item.stock] || item.stock}</MenuItem>
              ))}
            </TextField>
          </CardContent>
        </Card>
      </Grid>

      {!strategyId && <Grid item xs={12}><Alert severity="info">Select a strategy to view its full replay report.</Alert></Grid>}

      {metrics && (
        <Grid item xs={12}>
          <Card>
            <CardHeader title={`${reportQuery.data?.grade} Grade`} subheader={`Overall Score ${reportQuery.data?.overallScore}`} />
            <CardContent>
              <Grid container spacing={2}>
                {Object.entries(metrics).map(([key, value]) => (
                  <Grid item xs={6} md={3} key={key}>
                    <Typography color="text.secondary">{key}</Typography>
                    <Typography variant="h6">{String(value)}</Typography>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      )}

      {reportQuery.data?.trades?.length > 0 && (
        <Grid item xs={12}>
          <Card>
            <CardHeader title="Trades" />
            <CardContent>
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Direction</TableCell>
                      <TableCell>Entry</TableCell>
                      <TableCell>Exit</TableCell>
                      <TableCell>P&L</TableCell>
                      <TableCell>Reason</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reportQuery.data.trades.map((trade: any, index: number) => (
                      <TableRow key={`${trade.entryTime}-${index}`}>
                        <TableCell>{trade.direction}</TableCell>
                        <TableCell>{trade.entryPrice}</TableCell>
                        <TableCell>{trade.exitPrice}</TableCell>
                        <TableCell>{trade.profitLoss}</TableCell>
                        <TableCell>{trade.closeReason}</TableCell>
                      </TableRow>
                    ))}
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

export default BacktestReport;