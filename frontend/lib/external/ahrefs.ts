// src/external/ahrefs.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts } from './types';  
import { scale01 } from './types';

/** MOCK: Replace with Ahrefs API (DR, traffic, keywords). */  
async function mockAhrefs(domain?: string) {  
  return {  
    domainRating: 20 + Math.random() * 60, // 0..100  
    competitionIndex: 0.4 + Math.random() * 0.4, // 0..1-ish  
    raw: { domain },  
  };  
}

export async function fetchAhrefs(  
  input: Pick<ContextPackInput, 'domain' | 'weekEnd'>,  
  _opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {  
  const data = await mockAhrefs(input.domain);  
  const out: ExternalSignal[] = [];

  const dr = scale01(data.domainRating, 0, 100);  
  out.push({  
    source: 'ahrefs',  
    metric: 'visibility',  
    label: 'Domain visibility (Ahrefs DR)',  
    value: dr.value01,  
    ts: input.weekEnd,  
    raw: { domainRating: data.domainRating, domain: input.domain },  
    reliability: 'medium',  
  });

  out.push({  
    source: 'ahrefs',  
    metric: 'competitiveness',  
    label: 'Competitive pressure (Ahrefs)',  
    value: Math.max(0, Math.min(1, data.competitionIndex)),  
    ts: input.weekEnd,  
    raw: { competitionIndex: data.competitionIndex },  
    reliability: 'medium',  
  });

  return out;  
}
