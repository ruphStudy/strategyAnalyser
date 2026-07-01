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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
} from '@mui/material';
import { useEffect, useState } from 'react';
import api from '../services/api';

function Reports() {
  const [symbol, setSymbol] = useState('SBIN-EQ');

  const { data: tradeReport, isLoading: tradeLoading } = useQuery({
    queryKey: ['tradeReport', symbol],
    queryFn: () => api.getTradeHistoryReport(symbol).then((res) => res.data),
    staleTime: 5000,
  });

  const { data: aiReport, isLoading: aiLoading } = useQuery({
    queryKey: ['aiReport', symbol],
    queryFn: () => api.getAIAnalysisReport(symbol).then((res) => res.data),
    staleTime: 5000,
  });

  const { data: dailyReport, isLoading: dailyLoading } = useQuery({
    queryKey: ['dailyReport', symbol],
    queryFn: () => api.getDailySummary(symbol).then((res) => res.data),
    staleTime: 5000,
  });

  const handleExportJSON = async () => {
    try {
      const blob = await api.exportTradeHistoryJSON(symbol).then((res) => res.data);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trade-history-${symbol}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export failed', error);
    }
  };

  const handleExportCSV = async () => {
    try {
      const blob = await api.exportTradeHistoryCSV(symbol).then((res) => res.data);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trade-history-${symbol}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export failed', error);
    }
  };

  const isLoading = tradeLoading || aiLoading || dailyLoading;

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Grid container spacing={3}>
      {/* Daily Summary */}
      <Grid item xs={12}>
        <Card>
          <CardHeader
            title="Daily Summary"
            subheader={dailyReport?.date}
          />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">Total Pairs</Typography>
                <Typography variant="h5">{dailyReport?.totalTrades || 0}</Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">Winning Pairs</Typography>
                <Typography variant="h5" sx={{ color: 'green' }}>
                  {dailyReport?.winningTrades || 0}
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">Losing Pairs</Typography>
                <Typography variant="h5" sx={{ color: 'red' }}>
                  {dailyReport?.losingTrades || 0}
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">Win Rate</Typography>
                <Typography variant="h5">{dailyReport?.winRate || '0'}%</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography color="textSecondary">Net Profit</Typography>
                <Typography
                  variant="h6"
                  sx={{ color: (dailyReport?.netProfit || 0) >= 0 ? 'green' : 'red' }}
                >
                  ${dailyReport?.netProfit || 0}
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography color="textSecondary">Average Holding Time</Typography>
                <Typography variant="h6">{dailyReport?.averageHoldingTimeMinutes || 0}m</Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Trade History */}
      <Grid item xs={12}>
        <Card>
          <CardHeader
            title="Trade History"
            action={
              <Box display="flex" gap={1}>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleExportJSON}
                >
                  Export JSON
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleExportCSV}
                >
                  Export CSV
                </Button>
              </Box>
            }
          />
          <CardContent>
            <Typography color="textSecondary" sx={{ marginBottom: 2 }}>
              Total Trades: {tradeReport?.totalTrades || 0}
            </Typography>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow sx={{ backgroundColor: '#1e1e1e' }}>
                    <TableCell>Entry Time</TableCell>
                    <TableCell>Exit Time</TableCell>
                    <TableCell>Holding Time</TableCell>
                    <TableCell>Buy Entry</TableCell>
                    <TableCell>Buy Exit</TableCell>
                    <TableCell>Sell Entry</TableCell>
                    <TableCell>Sell Exit</TableCell>
                    <TableCell align="right">P&L</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(tradeReport?.trades || []).slice(0, 20).map((trade: any) => (
                    <TableRow key={trade.id}>
                      <TableCell>{new Date(trade.entryTime).toLocaleString()}</TableCell>
                      <TableCell>{new Date(trade.exitTime).toLocaleString()}</TableCell>
                      <TableCell>{trade.holdingTimeMinutes}m</TableCell>
                      <TableCell>${trade.buyTrade?.entryPrice.toFixed(2)}</TableCell>
                      <TableCell>${trade.buyTrade?.exitPrice.toFixed(2)}</TableCell>
                      <TableCell>${trade.sellTrade?.entryPrice.toFixed(2)}</TableCell>
                      <TableCell>${trade.sellTrade?.exitPrice.toFixed(2)}</TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: (trade.totalProfitLoss || 0) >= 0 ? 'green' : 'red' }}
                      >
                        ${trade.totalProfitLoss?.toFixed(2) || 0}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            {(!tradeReport?.trades || tradeReport.trades.length === 0) && (
              <Typography color="textSecondary" sx={{ marginTop: 2 }}>
                No trades yet
              </Typography>
            )}
          </CardContent>
        </Card>
      </Grid>

      {/* AI Analysis History */}
      <Grid item xs={12}>
        <Card>
          <CardHeader title="AI Analysis History" />
          <CardContent>
            <Grid container spacing={2} sx={{ marginBottom: 2 }}>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">Total Analyses</Typography>
                <Typography variant="h5">{aiReport?.totalAnalyses || 0}</Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">YES Decisions</Typography>
                <Typography variant="h5" sx={{ color: 'green' }}>
                  {aiReport?.decisions.yes || 0}
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">NO Decisions</Typography>
                <Typography variant="h5" sx={{ color: 'red' }}>
                  {aiReport?.decisions.no || 0}
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography color="textSecondary">Avg Confidence</Typography>
                <Typography variant="h5">{aiReport?.averageConfidence || 0}%</Typography>
              </Grid>
            </Grid>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow sx={{ backgroundColor: '#1e1e1e' }}>
                    <TableCell>Time</TableCell>
                    <TableCell>Decision</TableCell>
                    <TableCell align="right">Confidence</TableCell>
                    <TableCell align="right">Trend Strength</TableCell>
                    <TableCell align="right">Whipsaw Prob</TableCell>
                    <TableCell>Reason</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(aiReport?.analyses || []).slice(0, 20).map((analysis: any, idx: number) => (
                    <TableRow key={idx}>
                      <TableCell>{new Date(analysis.timestamp).toLocaleString()}</TableCell>
                      <TableCell>
                        <Chip
                          label={analysis.decision}
                          color={analysis.decision === 'YES' ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">{analysis.confidence}%</TableCell>
                      <TableCell align="right">{analysis.trendStrength}%</TableCell>
                      <TableCell align="right">{analysis.whipsawProbability}%</TableCell>
                      <TableCell>{analysis.reason.substring(0, 50)}...</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

export default Reports;
