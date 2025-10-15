// src/external/moz.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts } from './types';  
import { scale01 } from './types';

/** MOCK: Replace with Moz API (domain authority, visibility, keyword difficulty). */  
async function mockMoz(domain?: string) {  
  return {  
    domainAuthority: 25 + Math.random() * 50, // 0..100  
    keywordDifficulty: 30 + Math.random() * 50, // 0..100  
    raw: { domain },  
  };  
}

export async function fetchMoz(  
  input: Pick<ContextPackInput, 'domain' | 'weekEnd'>,  
  _opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {  
  const data = await mockMoz(input.domain);  
  const signals: ExternalSignal[] = [];

  const da = scale01(data.domainAuthority, 0, 100);  
  signals.push({  
    source: 'moz',  
    metric: 'visibility',  
    label: 'Domain visibility (Moz DA)',  
    value: da.value01,  
    ts: input.weekEnd,  
    raw: { domainAuthority: data.domainAuthority, domain: input.domain },  
    reliability: 'medium',  
  });

  const kd = scale01(data.keywordDifficulty, 0, 100);  
  signals.push({  
    source: 'moz',  
    metric: 'competitiveness',  
    label: 'Keyword difficulty (Moz)',  
    value: kd.value01,  
    ts: input.weekEnd,  
    raw: { keywordDifficulty: data.keywordDifficulty },  
    reliability: 'medium',  
  });

  return signals;  
}
