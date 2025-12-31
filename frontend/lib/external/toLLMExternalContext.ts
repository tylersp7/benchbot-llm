/**
 * LLM Context Serializer
 *
 * STATUS: ACTIVE (Core Utility)
 * This module transforms external signal packs into a compact JSON
 * format optimized for LLM prompt injection.
 *
 * PURPOSE:
 * Converts the full ExternalContextPack into a minimal, stable JSON
 * structure that fits within LLM token budgets while preserving
 * essential signal data.
 *
 * OUTPUT FORMAT:
 * ```json
 * {
 *   "weekEnd": "2025-01-01",
 *   "geo": "US",
 *   "category": "home_services",
 *   "external": {
 *     "demand_index": { "value": 0.72, "changeWk": 0.05, "changeYr": 0.12, "source": "semrush" },
 *     "category_interest": { ... },
 *     "brand_interest": { ... },
 *     "competitiveness": { ... },
 *     "traffic_share": { ... },
 *     "seasonality": { ... }
 *   },
 *   "notes": ["annotation1", "annotation2"]
 * }
 * ```
 *
 * SIGNAL EXTRACTION:
 * - Picks the first signal matching each metric type
 * - Preserves value, changeWk, changeYr, and source
 * - Null for missing metrics
 *
 * TOKEN BUDGET:
 * - Annotations limited to 6 to keep prompt compact
 * - Only essential metrics included (no raw data)
 *
 * USED BY:
 * - LLM orchestrator for forecast prompts
 * - Dashboard narrative generation
 *
 * @module lib/external/toLLMExternalContext
 * @status active
 * @mode utility
 */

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
