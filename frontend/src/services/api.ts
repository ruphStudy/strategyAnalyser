import axios, { AxiosInstance } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  // Market endpoints
  getMarketStatus() {
    return this.client.get('/market/status');
  }

  getCurrentSymbol() {
    return this.client.get('/market/current-symbol');
  }

  switchSymbol(symbol: string) {
    return this.client.post(`/market/switch-symbol/${symbol}`);
  }

  getHistoricalCandles(symbol: string) {
    return this.client.get(`/market/historical-candles/${symbol}`);
  }

  // Analysis endpoints
  getAnalysisStatus() {
    return this.client.get('/analysis/status');
  }

  startAnalysis() {
    return this.client.post('/analysis/start');
  }

  stopAnalysis() {
    return this.client.post('/analysis/stop');
  }

  isAnalysisRunning() {
    return this.client.get('/analysis/is-running');
  }

  // Dashboard endpoints
  getDashboard() {
    return this.client.get('/dashboard');
  }

  getTradeHistory(symbol: string) {
    return this.client.get(`/dashboard/trade-history/${symbol}`);
  }

  getAIHistory(symbol: string) {
    return this.client.get(`/dashboard/ai-history/${symbol}`);
  }

  getDailyReport(symbol: string) {
    return this.client.get(`/dashboard/daily-report/${symbol}`);
  }

  // Settings endpoints
  getSettings() {
    return this.client.get('/settings');
  }

  updateSettings(settings: any) {
    return this.client.put('/settings', settings);
  }

  // Reports endpoints
  getTradeHistoryReport(symbol: string, dateFrom?: string, dateTo?: string) {
    const params: Record<string, string> = {};
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    return this.client.get(`/reports/trade-history/${symbol}`, { params });
  }

  getAIAnalysisReport(symbol: string) {
    return this.client.get(`/reports/ai-analysis/${symbol}`);
  }

  getDailySummary(symbol: string) {
    return this.client.get(`/reports/daily-summary/${symbol}`);
  }

  exportTradeHistoryJSON(symbol: string) {
    return this.client.get(`/reports/trade-history/${symbol}/export/json`, {
      responseType: 'blob',
    });
  }

  exportTradeHistoryCSV(symbol: string) {
    return this.client.get(`/reports/trade-history/${symbol}/export/csv`, {
      responseType: 'blob',
    });
  }

  // AI Strategy Research endpoints
  runStrategyResearch(payload: { stock: string; timeframe: string; historicalPeriodDays: number; symbolName?: string }) {
    return this.client.post('/strategy-research/run', payload);
  }

  getStrategyResearchJobs(params: { stock?: string } = {}) {
    return this.client.get('/strategy-research/jobs', { params });
  }

  getStrategyResearchJob(jobId: string) {
    return this.client.get(`/strategy-research/jobs/${jobId}`);
  }

  getStrategyLibrary(params: { stock?: string; status?: string } = {}) {
    return this.client.get('/strategy-research/library', { params });
  }

  getActiveStrategy(stock: string) {
    return this.client.get(`/strategy-research/library/active/${stock}`);
  }

  updateStrategyLibraryStatus(libraryId: string, status: string) {
    return this.client.patch(`/strategy-research/library/${libraryId}/status`, { status });
  }

  getStrategyBacktestReport(strategyId: string) {
    return this.client.get(`/strategy-research/backtests/${strategyId}`);
  }

  getStrategyEvolution(stock: string) {
    return this.client.get(`/strategy-research/evolution/${stock}`);
  }

  getDirectionalDashboard() {
    return this.client.get('/directional-trading/dashboard');
  }

  getDirectionalSettings() {
    return this.client.get('/directional-trading/settings');
  }

  updateDirectionalSettings(settings: any) {
    return this.client.put('/directional-trading/settings', settings);
  }

  getDirectionalReports(dateFrom?: string, dateTo?: string) {
    const params: Record<string, string> = {};
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    return this.client.get('/directional-trading/reports', { params });
  }

  getDirectionalAnalysis(params: any = {}) {
    return this.client.get('/directional-trading/analysis', { params });
  }

  startDirectionalTrading() {
    return this.client.post('/directional-trading/start');
  }

  stopDirectionalTrading() {
    return this.client.post('/directional-trading/stop');
  }
}

export default new ApiClient();
