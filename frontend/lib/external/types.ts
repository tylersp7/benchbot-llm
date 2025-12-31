/**
 * External Signals Type Definitions
 *
 * STATUS: ACTIVE (Core Types)
 * This module defines all TypeScript types used by the external
 * signals pipeline. These types ensure consistency across all adapters.
 *
 * PURPOSE:
 * Provides type definitions for:
 * - Data sources (Source)
 * - Signal metrics (SignalMetric)
 * - Signal payloads (ExternalSignal)
 * - Context pack inputs (ContextPackInput)
 * - Fetcher options (FetcherOpts)
 *
 * KEY TYPES:
 *
 * Source: Identifier for data provider
 * - semrush, gtrends, moz, ahrefs, similarweb (SEO/marketing)
 * - fred, bls, census (economic data)
 * - wikipedia, gdelt (public interest)
 * - calendar (seasonality)
 * - internal (org data)
 *
 * SignalMetric: Type of signal measurement
 * - demand_index, category_interest, brand_interest
 * - competitiveness, visibility, traffic_share
 * - seasonality
 * - unemployment_rate, retail_sales, gdp_growth, etc.
 *
 * ExternalSignal: Single signal payload
 * - source, metric, label, value (0-1 normalized)
 * - changeWk, changeYr (deltas)
 * - raw (source-specific data)
 * - ts, reliability
 *
 * UTILITY FUNCTIONS:
 * - normalizeIndex(): Normalize time series to 0-1 scale
 * - scale01(): Linear scale a scalar to 0-1
 * - clamp01(): Clamp value to 0-1 range
 *
 * NORMALIZATION WINDOW:
 * - Default: 52 points (1 year of weekly data)
 * - Computes min/max within window for scaling
 *
 * USED BY:
 * - All external adapters
 * - buildContextPack.ts
 * - signals-db.ts
 * - API routes
 *
 * @module lib/external/types
 * @status active
 * @mode core-types
 */

export type Source =
  | "semrush"
  | "gtrends"
  | "moz"
  | "ahrefs"
  | "similarweb"
  | "calendar"
  | "curated"
  | "wikipedia"
  | "gdelt"
  | "fred"
  | "bls"
  | "census"
  | "internal";

export type SignalMetric =
  | 'demand_index' | 'category_interest' | 'brand_interest'
  | 'competitiveness' | 'visibility' | 'traffic_share'
  | 'seasonality'
  // Economic indicators (BLS, Census, FRED)
  | 'unemployment_rate' | 'job_growth'
  | 'retail_sales' | 'retail_index' | 'retail_sales_index'
  | 'consumer_confidence' | 'consumer_sentiment'
  | 'gdp_growth' | 'inflation_rate' | 'cpi_all_items';

export type Reliability = 'high' | 'medium' | 'low';

export type SeriesPoint = { ts: string; value: number }; // weekly or daily

export type ExternalSignal = {  
  source: Source;  
  metric: SignalMetric;  
  label: string;  
  value: number | null;       // normalized 0..1 (or 0..100 for Some UIs – we keep 0..1 here)  
  changeWk?: number | null;   // WoW delta in normalized units (−1..+1)  
  changeYr?: number | null;   // YoY delta in normalized units (−1..+1)  
  raw?: Record<string, unknown>;  
  ts: string;                 // ISO week ending  
  reliability?: Reliability;  
};

export type ContextPackInput = {  
  weekEnd: string;               // ISO date (week end)  
  geo?: string;                  // 'US', 'US-CA', etc.  
  domain?: string;               // client domain for domain-based APIs  
  brandTerms: string[];          // ["acme", "acme software"]  
  categoryTerms: string[];       // ["construction crm", ..."]  
  category?: string;             // normalized taxonomy label  
  orgId?: string;                // Clerk org id for persistence/cache
  userId?: string;               // Clerk user id for provenance
};  

export type FetchImplementation = (input: RequestInfo, init?: RequestInit) => Promise<Response>;

export type FetcherOpts = {  
  apiKey?: string;  
  rateLimitPerMin?: number;  
  rateLimitQps?: number;
  timeoutMs?: number;  
  fetchImpl?: FetchImplementation;
  endpointOverride?: string;
  headers?: Record<string, string>;
  forceLive?: boolean;
  forceMock?: boolean;
};

export type NormalizeResult = {  
  value01: number | null;  
  wow: number | null;  
  yoy: number | null;  
  window: { min: number; max: number } | null;  
};

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/**  
 * Normalizes a time series to 0..1 over a rolling window (default 52 points).  
 * Returns current value (last point) scaled to 0..1 and simple WoW/YoY deltas in normalized units.  
 */  
export function normalizeIndex(series: SeriesPoint[], windowPoints = 52): NormalizeResult {  
  if (!series?.length) return { value01: null, wow: null, yoy: null, window: null };  
  const last = series[series.length - 1]?.value ?? null;  
  const prev = series[series.length - 2]?.value ?? null;  
  const yearAgo = series[series.length - 53]?.value ?? null;

  // window = last N points (or full series if shorter)  
  const start = Math.max(0, series.length - windowPoints);  
  const win = series.slice(start).map(p => p.value).filter(v => Number.isFinite(v));  
  if (!win.length) return { value01: null, wow: null, yoy: null, window: null };

  const min = Math.min(...win);  
  const max = Math.max(...win);  
  const span = Math.max(1e-9, max - min); // prevent div/0

  const scale = (v: number | null) =>
    v === null || v === undefined ? null : clamp01((v - min) / span);

  const cur01 = scale(last);  
  const prev01 = scale(prev);  
  const yr01 = scale(yearAgo);

  return {
    value01: cur01,
    wow:
      cur01 !== null && cur01 !== undefined && prev01 !== null && prev01 !== undefined
        ? cur01 - prev01
        : null,
    yoy:
      cur01 !== null && cur01 !== undefined && yr01 !== null && yr01 !== undefined
        ? cur01 - yr01
        : null,
    window: { min, max },
  };
}

/** Simple linear scale 0..1 from a scalar (with optional clamp range). */  
export function scale01(value: number | null | undefined, min = 0, max = 100): { value01: number | null } {  
  if (value === null || value === undefined || !Number.isFinite(value)) return { value01: null };  
  const span = Math.max(1e-9, max - min);  
  return { value01: clamp01((value - min) / span) };  
}

export type ExternalRunRef = {
  source: Source;
  runId: string;
  termSetId?: string | null;
};
