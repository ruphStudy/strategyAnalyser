const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export interface InstrumentOption {
  instrumentKey: string;
  tradingSymbol: string;
  displayName: string;
  exchange: string;
  instrumentType?: string;
  lotSize?: number;
  isDerivative?: boolean;
}

export function getFallbackSymbolLabel(symbol: string): string {
  return symbol?.includes('|') ? symbol.split('|').pop() || symbol : symbol;
}

export async function searchInstrumentLabel(symbol: string): Promise<[string, string]> {
  try {
    const response = await fetch(`${API_BASE_URL}/market/instruments/resolve?keys=${encodeURIComponent(symbol)}`, { method: 'POST' });
    if (!response.ok) {
      throw new Error('Resolve failed');
    }

    const instruments = await response.json();
    const matchedInstrument = Array.isArray(instruments) && instruments.length > 0 ? instruments[0] : null;

    return [symbol, matchedInstrument?.tradingSymbol || matchedInstrument?.displayName || getFallbackSymbolLabel(symbol)];
  } catch (error) {
    return [symbol, getFallbackSymbolLabel(symbol)];
  }
}

export async function getInstrumentLabelMap(symbols: string[]): Promise<Record<string, string>> {
  if (symbols.length === 0) {
    return {};
  }

  try {
    const uniqueSymbols = Array.from(new Set(symbols.filter(Boolean)));
    const response = await fetch(`${API_BASE_URL}/market/instruments/resolve?keys=${uniqueSymbols.map(encodeURIComponent).join(',')}`, { method: 'POST' });
    
    if (!response.ok) {
      throw new Error('Bulk resolve failed');
    }

    const instruments = await response.json();
    const map: Record<string, string> = {};

    uniqueSymbols.forEach((symbol) => {
      const instrument = Array.isArray(instruments) 
        ? instruments.find((inst: any) => inst.instrumentKey === symbol)
        : null;
      map[symbol] = instrument?.tradingSymbol || instrument?.displayName || getFallbackSymbolLabel(symbol);
    });

    return map;
  } catch (error) {
    return Object.fromEntries(symbols.map((s) => [s, getFallbackSymbolLabel(s)]));
  }
}

export async function searchInstruments(query: string): Promise<InstrumentOption[]> {
  if (!query || query.trim().length < 2) {
    return [];
  }
  
  const response = await fetch(`${API_BASE_URL}/market/search?query=${encodeURIComponent(query)}`);
  if (!response.ok) {
    throw new Error('Instrument search failed');
  }

  return response.json();
}

export async function resolveInstruments(instrumentKeys: string[]): Promise<InstrumentOption[]> {
  if (instrumentKeys.length === 0) {
    return [];
  }

  try {
    const response = await fetch(`${API_BASE_URL}/market/instruments/resolve?keys=${instrumentKeys.map(encodeURIComponent).join(',')}`, { method: 'POST' });
    
    if (!response.ok) {
      return [];
    }

    return response.json();
  } catch (error) {
    return [];
  }
}

export function getInstrumentOptionLabel(option: InstrumentOption): string {
  const type = option.instrumentType ? ` (${option.instrumentType})` : '';
  return `${option.tradingSymbol}${type} - ${option.displayName}`;
}