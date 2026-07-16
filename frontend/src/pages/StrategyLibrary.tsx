import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, CardContent, CardHeader, Chip, Grid, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import api from '../services/api';
import { getInstrumentLabelMap } from '../services/instrumentLabels';

function StrategyLibrary() {
  const [status, setStatus] = useState('');
  const queryClient = useQueryClient();
  const libraryQuery = useQuery({
    queryKey: ['strategy-library', status],
    queryFn: () => api.getStrategyLibrary({ status }).then((response) => response.data),
  });
  const symbols = Array.from(new Set((libraryQuery.data || []).map((item: any) => item.stock).filter(Boolean)));
  const labelQuery = useQuery({
    queryKey: ['strategy-library-labels', symbols],
    queryFn: () => getInstrumentLabelMap(symbols),
    enabled: symbols.length > 0,
    staleTime: 5 * 60 * 1000,
  });
  const statusMutation = useMutation({
    mutationFn: ({ libraryId, nextStatus }: { libraryId: string; nextStatus: string }) => api.updateStrategyLibraryStatus(libraryId, nextStatus),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['strategy-library'] }),
  });

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title="Strategy Library" action={(
            <TextField select size="small" label="Status" value={status} onChange={(event) => setStatus(event.target.value)} sx={{ minWidth: 160 }}>
              <MenuItem value="">All</MenuItem>
              <MenuItem value="ACTIVE">ACTIVE</MenuItem>
              <MenuItem value="INACTIVE">INACTIVE</MenuItem>
              <MenuItem value="ARCHIVED">ARCHIVED</MenuItem>
            </TextField>
          )} />
          <CardContent>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Strategy</TableCell>
                    <TableCell>Stock</TableCell>
                    <TableCell>Grade</TableCell>
                    <TableCell>Score</TableCell>
                    <TableCell>Win Rate</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(libraryQuery.data || []).map((item: any) => (
                    <TableRow key={item.libraryId}>
                      <TableCell>
                        <Typography fontWeight={600}>{item.completeStrategy?.strategyName}</Typography>
                        <Typography variant="caption" color="text.secondary">{item.completeStrategy?.type}</Typography>
                      </TableCell>
                      <TableCell>{item.symbolName || labelQuery.data?.[item.stock] || item.stock}</TableCell>
                      <TableCell><Chip label={item.grade} color={item.grade?.startsWith('A') ? 'success' : 'default'} /></TableCell>
                      <TableCell>{item.overallScore}</TableCell>
                      <TableCell>{item.backtestResult?.metrics?.winRate || 0}%</TableCell>
                      <TableCell><Chip size="small" label={item.status} color={item.status === 'ACTIVE' ? 'primary' : 'default'} /></TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1}>
                          <Button size="small" disabled={item.status === 'ACTIVE' || statusMutation.isPending} onClick={() => statusMutation.mutate({ libraryId: item.libraryId, nextStatus: 'ACTIVE' })}>Activate</Button>
                          <Button size="small" disabled={item.status === 'ARCHIVED' || statusMutation.isPending} onClick={() => statusMutation.mutate({ libraryId: item.libraryId, nextStatus: 'ARCHIVED' })}>Archive</Button>
                        </Stack>
                      </TableCell>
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

export default StrategyLibrary;