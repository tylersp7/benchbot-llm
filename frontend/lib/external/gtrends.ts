// src/external/gtrends.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from './types';  
import { normalizeIndex } from './types';

/** MOCK: Replace with real Google Trends library/API. */  
async function mockTrends(terms: string[], weeks = 60): Promise<SeriesPoint[]> {  
  const base = 40 + Math.random() * 30;  
  return Array.from({ length: weeks }, (_, i) => ({  
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5).toISOString().slice(0, 10),  
    value: Math.max(0, base + Math.sin(i / 4) * 25 + (Math.random() - 0.5) * 10),  
  }));  
}

export async function fetchGTrends(  
  input: Pick<ContextPackInput, 'brandTerms' | 'categoryTerms' | 'weekEnd' | 'geo'>,  
  _opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {  
  // TODO: implement real Trends query per term; combine as median/mean  
  const [catSeries, brandSeries] = await Promise.all([  
    mockTrends(input.categoryTerms),  
    mockTrends(input.brandTerms),  
  ]);

  const out: ExternalSignal[] = [];

  if (catSeries.length) {  
    const n = normalizeIndex(catSeries, 52);  
    out.push({  
      source: 'gtrends',  
      metric: 'category_interest',  
      label: 'Google Trends (category)',  
      value: n.value01,  
      changeWk: n.wow,  
      changeYr: n.yoy,  
      raw: { terms: input.categoryTerms },  
      ts: input.weekEnd,  
      reliability: 'medium',  
    });  
  }

  if (brandSeries.length) {  
    const n = normalizeIndex(brandSeries, 52);  
    out.push({  
      source: 'gtrends',  
      metric: 'brand_interest',  
      label: 'Google Trends (brand)',  
      value: n.value01,  
      changeWk: n.wow,  
      changeYr: n.yoy,  
      raw: { terms: input.brandTerms },  
      ts: input.weekEnd,  
      reliability: 'medium',  
    });  
  }

  return out;  
}
