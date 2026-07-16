import { useState } from 'react';
import { ThemeProvider, createTheme, CssBaseline, IconButton, SvgIcon } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AppBar, Toolbar, Box, Container, Drawer, List, Typography } from '@mui/material';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';
import Reports from './pages/Reports';
import AnalysisHistoryPage from './pages/AnalysisHistoryPage';
import StrategyResearch from './pages/StrategyResearch';
import ResearchHistory from './pages/ResearchHistory';
import StrategyLibrary from './pages/StrategyLibrary';
import BacktestReport from './pages/BacktestReport';
import StrategyEvolution from './pages/StrategyEvolution';
import DirectionalDashboard from './pages/DirectionalDashboard';
import DirectionalSettings from './pages/DirectionalSettings';
import DirectionalReports from './pages/DirectionalReports';
import DirectionalAnalysis from './pages/DirectionalAnalysis';
import AppNavigationItems from './components/navigation/AppNavigationItems';
import './App.css';

function MenuIcon() {
  return (
    <SvgIcon>
      <path d="M3 18h18v-2H3v2Zm0-5h18v-2H3v2Zm0-7v2h18V6H3Z" />
    </SvgIcon>
  );
}

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#1976d2',
    },
    secondary: {
      main: '#dc004e',
    },
    background: {
      default: '#121212',
      paper: '#1e1e1e',
    },
  },
});

const queryClient = new QueryClient();

function App() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Router>
          <Box sx={{ display: 'flex' }}>
            {/* App Bar */}
            <AppBar position="fixed">
              <Toolbar>
                <IconButton
                  color="inherit"
                  edge="start"
                  onClick={() => setDrawerOpen(true)}
                  sx={{ marginRight: 2 }}
                  aria-label="open navigation"
                >
                  <MenuIcon />
                </IconButton>
                <Typography variant="h6" sx={{ flexGrow: 1 }}>
                  Trading Strategy Simulator
                </Typography>
              </Toolbar>
            </AppBar>

            {/* Drawer */}
            <Drawer
              variant="temporary"
              open={drawerOpen}
              onClose={() => setDrawerOpen(false)}
              sx={{
                width: 250,
                '& .MuiDrawer-paper': {
                  width: 250,
                  marginTop: '64px',
                },
              }}
            >
              <List>
                <AppNavigationItems onClick={() => setDrawerOpen(false)} />
              </List>
            </Drawer>

            {/* Main Content */}
            <Box
              component="main"
              sx={{
                flexGrow: 1,
                p: 3,
                marginTop: '64px',
                width: '100%',
              }}
            >
              <Container maxWidth="lg">
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/analysis-history" element={<AnalysisHistoryPage />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/strategy-research" element={<StrategyResearch />} />
                  <Route path="/strategy-research/history" element={<ResearchHistory />} />
                  <Route path="/strategy-research/library" element={<StrategyLibrary />} />
                  <Route path="/strategy-research/backtest" element={<BacktestReport />} />
                  <Route path="/strategy-research/evolution" element={<StrategyEvolution />} />
                  <Route path="/directional-trading" element={<DirectionalDashboard />} />
                  <Route path="/directional-trading/settings" element={<DirectionalSettings />} />
                  <Route path="/directional-trading/analysis" element={<DirectionalAnalysis />} />
                  <Route path="/directional-trading/reports" element={<DirectionalReports />} />
                </Routes>
              </Container>
            </Box>
          </Box>
        </Router>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
