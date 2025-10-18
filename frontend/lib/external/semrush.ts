// src/external/semrush.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from './types';  
import { normalizeIndex, scale01 } from './types';

/** MOCK: Replace with real SEMrush REST calls. */  
async function mockSemrush(categoryTerms: string[], weekEnd: string) {  
  // Fake weekly volume index for last 60 weeks  
  const weeks = 60;  
  const base = Math.random() * 50 + 50;  
  const series: SeriesPoint[] = Array.from({ length: weeks }, (_, i) => ({  
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5).toISOString().slice(0, 10),  
    value: base + Math.sin(i / 3) * 15 + (i * 0.3),  
  }));  
  const competitionIndex = 62 + Math.random() * 25; // 0..100-ish  
  return { categoryVolumeIdx: series, competitionIndex, weekEnd, raw: { terms: categoryTerms } };  
}

export async function fetchSemrush(  
  input: Pick<ContextPackInput, 'categoryTerms' | 'weekEnd'>,  
  _opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {  
  // TODO: use opts.apiKey and call real endpoints  
  const resp = await mockSemrush(input.categoryTerms, input.weekEnd);

  const signals: ExternalSignal[] = [];

  if (resp.categoryVolumeIdx?.length) {  
    const n = normalizeIndex(resp.categoryVolumeIdx, 52);  
    signals.push({  
      source: 'semrush',  
      metric: 'demand_index',  
      label: 'Search demand (category)',  
      value: n.value01,  
      changeWk: n.wow,  
      changeYr: n.yoy,  
      raw: { window: n.window, terms: input.categoryTerms },  
      ts: input.weekEnd,  
      reliability: 'high',  
    });  
  }

  if (resp.competitionIndex !== null && resp.competitionIndex !== undefined) {  
    const s = scale01(resp.competitionIndex, 0, 100);  
    signals.push({  
      source: 'semrush',  
      metric: 'competitiveness',  
      label: 'Competitive pressure',  
      value: s.value01,  
      ts: input.weekEnd,  
      raw: { competitionIndex: resp.competitionIndex },  
      reliability: 'high',  
    });  
  }

  return signals;  
}
