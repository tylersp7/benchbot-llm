// src/external/similarweb.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from './types';  
import { normalizeIndex } from './types';

/** MOCK: Replace with Similarweb Category API (traffic index per category). */  
async function mockSimilarweb(_category: string | undefined): Promise<SeriesPoint[]> {  
  const weeks = 60;  
  const base = 70 + Math.random() * 20;  
  return Array.from({ length: weeks }, (_, i) => ({  
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5).toISOString().slice(0, 10),  
    value: base + Math.cos(i / 3) * 18 + (Math.random() - 0.5) * 8,  
  }));  
}

export async function fetchSimilarweb(  
  input: Pick<ContextPackInput, 'category' | 'weekEnd'>,  
  _opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {  
  const series = await mockSimilarweb(input.category);  
  const n = normalizeIndex(series, 52);

  return [{  
    source: 'similarweb',  
    metric: 'traffic_share',  
    label: 'Category traffic index (Similarweb)',  
    value: n.value01,  
    changeWk: n.wow,  
    changeYr: n.yoy,  
    raw: { category: input.category, window: n.window },  
    ts: input.weekEnd,  
    reliability: 'medium',  
  }];  
}
