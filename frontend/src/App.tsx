import { useState, useEffect } from 'react';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import { AppBar, Toolbar, Box, Container, Drawer, List, ListItem, ListItemText, Typography } from '@mui/material';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';
import Reports from './pages/Reports';
import './App.css';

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
                <ListItem component={Link} to="/" onClick={() => setDrawerOpen(false)}>
                  <ListItemText primary="Dashboard" />
                </ListItem>
                <ListItem component={Link} to="/settings" onClick={() => setDrawerOpen(false)}>
                  <ListItemText primary="Settings" />
                </ListItem>
                <ListItem component={Link} to="/reports" onClick={() => setDrawerOpen(false)}>
                  <ListItemText primary="Reports" />
                </ListItem>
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
                  <Route path="/reports" element={<Reports />} />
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
