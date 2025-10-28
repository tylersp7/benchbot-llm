// src/external/toLLMExternalContext.ts  
import type { ExternalContextPack } from './buildContextPack';
import type { ExternalSignal } from './types';

const pickMetric = (signals: ExternalSignal[], metric: string) =>  
  signals.find(s => s.metric === metric);

const toMini = (s?: ExternalSignal | null) =>  
  s ? {  
    value: s.value ?? null,  
    changeWk: s.changeWk ?? null,  
    changeYr: s.changeYr ?? null,  
    source: s.source,  
  } : null;

/** Export a compact, stable JSON object for prompting. */  
export function toLLMExternalContext(pack: ExternalContextPack) {  
  const { weekEnd, geo, category, signals, annotations } = pack;

  return {  
    weekEnd,  
    geo: geo ?? null,  
    category: category ?? null,  
    external: {  
      demand_index:   toMini(pickMetric(signals, 'demand_index')),  
      category_interest: toMini(pickMetric(signals, 'category_interest')),  
      brand_interest: toMini(pickMetric(signals, 'brand_interest')),  
      competitiveness: toMini(pickMetric(signals, 'competitiveness')),  
      traffic_share:   toMini(pickMetric(signals, 'traffic_share')),  
      seasonality:     toMini(pickMetric(signals, 'seasonality')),  
    },  
    notes: annotations.slice(0, 6), // keep it brief for prompt budget  
  };  
}
