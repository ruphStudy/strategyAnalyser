import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Chip, CircularProgress, Grid, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import api from '../services/api';
import { getInstrumentLabelMap } from '../services/instrumentLabels';

function formatDate(value: string | number | Date | undefined) {
  return value ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value)) : '-';
}

function ResearchHistory() {
  const historyQuery = useQuery({
    queryKey: ['strategy-research-history'],
    queryFn: () => api.getStrategyResearchJobs().then((response) => response.data),
  });
  const symbols = Array.from(new Set((historyQuery.data || []).map((job: any) => job.stock).filter(Boolean)));
  const labelQuery = useQuery({
    queryKey: ['strategy-research-history-labels', symbols],
    queryFn: () => getInstrumentLabelMap(symbols),
    enabled: symbols.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Research History" />
          <CardContent>
            {historyQuery.isLoading ? <CircularProgress /> : (
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Job</TableCell>
                      <TableCell>Stock</TableCell>
                      <TableCell>Timeframe</TableCell>
                      <TableCell>Period</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Strategies</TableCell>
                      <TableCell>Completed</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(historyQuery.data || []).map((job: any) => (
                      <TableRow key={job.jobId}>
                        <TableCell><Typography variant="body2">{job.jobId}</Typography></TableCell>
                        <TableCell>{job.symbolName || labelQuery.data?.[job.stock] || job.stock}</TableCell>
                        <TableCell>{job.timeframe}</TableCell>
                        <TableCell>{job.historicalPeriodDays} Days</TableCell>
                        <TableCell><Chip size="small" label={job.status} /></TableCell>
                        <TableCell>{job.generatedStrategyCount || 0}</TableCell>
                        <TableCell>{formatDate(job.completedAt || job.createdAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

export default ResearchHistory;