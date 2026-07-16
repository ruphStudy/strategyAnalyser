import { Grid, TextField, Select, MenuItem, FormControl, InputLabel } from '@mui/material';

interface FilterConfig {
  type: 'date' | 'select' | 'text';
  label: string;
  value: string;
  onChange: (value: string) => void;
  options?: { label: string; value: string }[];
}

interface AnalyticsFiltersProps {
  filters: FilterConfig[];
}

export default function AnalyticsFilters({ filters }: AnalyticsFiltersProps) {
  return (
    <Grid container spacing={2} sx={{ mb: 2 }}>
      {filters.map((filter, index) => (
        <Grid item xs={12} md={2} key={index}>
          {filter.type === 'date' && (
            <TextField
              fullWidth
              label={filter.label}
              type="date"
              InputLabelProps={{ shrink: true }}
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
            />
          )}
          {filter.type === 'select' && (
            <FormControl fullWidth>
              <InputLabel>{filter.label}</InputLabel>
              <Select value={filter.value} onChange={(e) => filter.onChange(e.target.value)} label={filter.label}>
                <MenuItem value="">All</MenuItem>
                {filter.options?.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
        </Grid>
      ))}
    </Grid>
  );
}
