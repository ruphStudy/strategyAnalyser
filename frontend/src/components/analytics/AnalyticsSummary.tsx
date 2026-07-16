import { Card, CardContent, CardHeader, Grid, Typography } from '@mui/material';

interface AnalyticsSummaryProps {
  title: string;
  items: Array<[string, string | number]> | Array<Array<string | number>>;
}

export default function AnalyticsSummary({ title, items }: AnalyticsSummaryProps) {
  return (
    <Card sx={{ mb: 2 }}>
      <CardHeader title={title} />
      <CardContent>
        <Grid container spacing={2}>
          {items.map(([label, value]) => (
            <Grid item xs={6} md={3} key={String(label)}>
              <Typography color="textSecondary" variant="body2">{label}</Typography>
              <Typography variant="h6">{value ?? 0}</Typography>
            </Grid>
          ))}
        </Grid>
      </CardContent>
    </Card>
  );
}
