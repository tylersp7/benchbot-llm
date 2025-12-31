/**
 * Calendar/Seasonality Signal Adapter
 *
 * STATUS: ACTIVE (Cheap Mode)
 * This adapter is active in cheap mode (no external API calls).
 * Included in DEFAULT_CHEAP_SOURCES.
 *
 * PURPOSE:
 * Provides calendar-based seasonality signals for known retail/marketing
 * events (holidays, shopping seasons) to improve forecast accuracy.
 *
 * METRICS PROVIDED:
 * - seasonality: Binary flag (1.0) when week matches known event
 *
 * SUPPORTED EVENTS (US):
 * - Thanksgiving Week
 * - Black Friday / Cyber Monday
 * - Christmas Week
 * - (Extensible: add more holidays as needed)
 *
 * COST:
 * - FREE: No external API calls, pure computation
 *
 * LIMITATIONS:
 * - Currently US-only (geo !== 'US' returns empty)
 * - Limited holiday set; extend HOLIDAYS_US for more coverage
 * - Consider integrating a holiday library for comprehensive coverage
 *
 * USED BY:
 * - buildContextPack.ts (when 'calendar' in enabledCheapSources())
 *
 * @module lib/external/calendar
 * @status active
 * @mode cheap
 * @cost free
 */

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
