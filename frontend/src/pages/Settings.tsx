import { useQuery, useMutation } from '@tanstack/react-query';
import {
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
} from '@mui/material';
import { useState, useEffect } from 'react';
import api from '../services/api';

function Settings() {
  const { data: settings, isLoading, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.getSettings().then((res) => res.data),
  });

  const [formData, setFormData] = useState({
    selectedStock: '',
    quantity: 1,
    buySLPercent: 1,
    buyTargetPercent: 3,
    sellSLPercent: 1,
    sellTargetPercent: 3,
    aiAnalysisIntervalMinutes: 15,
  });

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  const updateMutation = useMutation({
    mutationFn: (data: typeof formData) => api.updateSettings(data),
    onSuccess: () => {
      refetch();
    },
  });

  const handleChange = (field: string) => (event: any) => {
    setFormData({
      ...formData,
      [field]: field.includes('Percent') || field.includes('quantity') || field.includes('Interval')
        ? parseFloat(event.target.value)
        : event.target.value,
    });
  };

  const handleSubmit = () => {
    updateMutation.mutate(formData);
  };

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
                <TextField
                  fullWidth
                  label="Selected Stock Symbol"
                  value={formData.selectedStock}
                  onChange={handleChange('selectedStock')}
                  placeholder="e.g., SBIN-EQ"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Quantity"
                  value={formData.quantity}
                  onChange={handleChange('quantity')}
                  inputProps={{ step: 1, min: 1 }}
                />
              </Grid>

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
                    disabled={updateMutation.isPending}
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
