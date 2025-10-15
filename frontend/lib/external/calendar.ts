// src/external/calendar.ts  
import type { ExternalSignal } from './types';

const HOLIDAYS_US = [  
  // minimal sample; extend with a real holiday lib or CSV  
  { label: 'Thanksgiving Week', isoWeeks: ['2025-11-23','2025-11-30'] },  
  { label: 'Black Friday / Cyber Monday', isoWeeks: ['2025-11-30'] },  
  { label: 'Christmas Week', isoWeeks: ['2025-12-21','2025-12-28'] },  
];

export function computeCalendarFlags(weekEndISO: string, geo = 'US'): ExternalSignal[] {  
  if (geo !== 'US') return [];  
  const hit = HOLIDAYS_US.find(h => h.isoWeeks.includes(weekEndISO));  
  if (!hit) return [];  
  return [{  
    source: 'calendar',  
    metric: 'seasonality',  
    label: hit.label,  
    value: 1.0,  
    ts: weekEndISO,  
    reliability: 'high',  
    raw: { geo, weekEndISO },  
  }];  
}
