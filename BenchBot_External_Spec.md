Focused on **SEMrush**, **Google Trends**, and a few light-weight enrichment feeds. This plugs into Specs \#1–5 to improve reliability warnings, forecasts, and LLM narratives — while keeping PDFs small and server-only.

---

# **BenchBot — External Signals & Industry Enrichment (Spec \#6)**

## **1\) Goals**

* Pull **industry context** (demand, competition, seasonality) to **improve forecasts**, **adjust confidence**, and **explain “why.”**  
* Feed the LLM a compact, normalized **Context Pack** per client/week.  
* Add **transparent annotations** (e.g., “Search demand rising 18% WoW in your category”).

---

## **2\) Sources (MVP)**

1. **SEMrush** (paid, REST):  
   * Domain/keyword: **Organic Visibility Score, Keyword Difficulty, Volume trend index**, Top Competitors, CPC.  
   * Competitive snapshot: “Who is rising?” for category terms.  
2. **Google Trends** (public, REST-ish via trends APIs):  
   * **Interest over time** for category & brand terms (weekly).  
   * Regional interest (if geo provided), related queries (rising).  
3. **Calendars & Events** (light-weight):  
   * **Holidays** (country/state), **known seasonal events** (e.g., Black Friday week).  
   * Optional: public events CSV you maintain per vertical (e.g., tax season).

Do the same for Moz/Ahrefs parity endpoints, Similarweb category index

Optional: social-ads libraries (FYI only; not in MVP).

---

## **3\) Data Model Additions**

// For a given org/client/week  
type ExternalSignal \= {  
  source: 'semrush' | 'gtrends' | 'calendar' | 'curated';  
  metric: 'demand\_index' | 'competitiveness' | 'seasonality' | 'brand\_interest' | 'category\_interest';  
  label: string;                 // e.g., "Search demand (category)"  
  value: number | null;          // normalized 0..1 (or 0..100), see normalization  
  changeWk?: number | null;      // WoW change (normalized)  
  changeYr?: number | null;      // YoY change (normalized)  
  raw?: Record\<string, unknown\>; // raw snippet for traceability  
  ts: string;                    // ISO week end  
  reliability?: 'high'|'medium'|'low';  
};

type ExternalContextPack \= {  
  weekEnd: string;               // ISO date  
  geo?: string;                  // e.g., 'US', 'US-CA'  
  category: string;              // normalized taxonomy label  
  brandTerms: string\[\];          // e.g., \["acme co", "acme software"\]  
  categoryTerms: string\[\];       // e.g., \["construction crm", "builder crm", ...\]  
  signals: ExternalSignal\[\];  
  annotations: string\[\];         // human-readable bullets used by UI/PDF/LLM  
};

type ClientReportV2 \= {  
  ...  
  external?: ExternalContextPack;  
};

---

## **4\) Normalization & Scoring**

### **4.1 Demand Index (0..1)**

* For each series (SEMrush volume index, Google Trends 0–100), **rescale to 0..1** over a rolling 52-week window.  
* Compute `changeWk` as `(thisWeek - lastWeek)`, `changeYr` as `(thisWeek - week(-52))`, both in normalized units.

### **4.2 Competitiveness (0..1)**

* SEMrush **Keyword Difficulty** or **Competition Index** → min-max scale to 0..1.  
* Add a **competitor\_rise\_score** if ≥2 competitors’ visibility up ≥ x% over 4 weeks.

### **4.3 Seasonality Flags**

* Calendar: binary/weight (e.g., holiday weeks \= 1.0; shoulder weeks \= 0.5).  
* Trends: detect **seasonal uplift** if `thisWeek > 0.8 * 52w max` **and** sustained \+↑ in 3 of 4 weeks.

### **4.4 Reliability**

* If API returns sparse or noisy data (e.g., few trend points), mark source `reliability='low'` → warnings toned down.

---

## **5\) Pipeline**

### **5.1 Inputs**

* `orgId, clientSlug, category, brandTerms[], categoryTerms[], geo`  
* If `category/terms` are missing, map using your **Industry Taxonomy** (simple rule set, fallback from client upload).

### **5.2 Ingestion (server-only; Node runtime)**

* **SEMrush**: pull weekly volume/visibility for `categoryTerms` and top competitors.  
* **Google Trends**: fetch **interest\_over\_time** for `categoryTerms` and `brandTerms` (weekly window matching report).  
* **Calendars**: compute seasonal flags for the week.

### **5.3 Transform**

* Smooth with **7-day or weekly** median filter.  
* Normalize (0..1); compute WoW and YoY deltas.  
* Build **ExternalContextPack** and cache (per org/week) in DB or KV store with TTL (e.g., 7 days).

### **5.4 Outputs**

* `report.external = contextPack`  
* **Reliability Engine** (Spec \#1) consumes seasonality & competitor signals to create warnings.  
* **Confidence Adjuster** (Spec \#2) uses demand/coverage to modulate confidence.  
* **LLM Prompt Builder** consumes compact facts (see §8).

---

## **6\) Config**

type ExternalConfig \= {  
  semrush: { enabled: boolean; apiKey: string; rateLimitPerMin: number; };  
  gtrends: { enabled: boolean; rateLimitPerMin: number; geoDefault: string; };  
  calendar: { enabled: boolean; regions: string\[\]; };  
  terms: {  
    // per org or per category  
    brand: string\[\];     // eg from client setup  
    category: string\[\];  // curated or inferred  
  };  
  normalization: { windowWeeks: 52; };  
};

* Keep in **org-level Settings**; secure keys server-side only.

---

## **7\) Server Pseudocode (TypeScript)**

// external/fetch-context-pack.ts  
export async function buildExternalContextPack(input: {  
  orgId: string; weekEnd: string; geo?: string; category?: string;  
  brandTerms: string\[\]; categoryTerms: string\[\];  
}): Promise\<ExternalContextPack\> {  
  const { orgId, weekEnd, geo='US', brandTerms, categoryTerms } \= input;

  const \[sem, gtr, cal\] \= await Promise.all(\[  
    fetchSemrush(categoryTerms).catch(()=\>null),  
    fetchGTrends({ brandTerms, categoryTerms, geo }).catch(()=\>null),  
    computeCalendarFlags({ weekEnd, geo }).catch(()=\>null),  
  \]);

  const signals: ExternalSignal\[\] \= \[\];

  if (sem?.categoryVolumeIdx \!= null) {  
    const { value01, wow, yoy, raw } \= normalizeIndex(sem.categoryVolumeIdx);  
    signals.push({  
      source: 'semrush', metric: 'demand\_index', label: 'Search demand (category)',  
      value: value01, changeWk: wow, changeYr: yoy, raw, ts: weekEnd, reliability: 'high'  
    });  
  }

  if (gtr?.categoryInterest \!= null) {  
    const { value01, wow, yoy, raw } \= normalizeIndex(gtr.categoryInterest);  
    signals.push({  
      source: 'gtrends', metric: 'category\_interest', label: 'Google Trends (category)',  
      value: value01, changeWk: wow, changeYr: yoy, raw, ts: weekEnd, reliability: gtr.reliability  
    });  
  }

  if (gtr?.brandInterest \!= null) {  
    const { value01, wow, yoy, raw } \= normalizeIndex(gtr.brandInterest);  
    signals.push({  
      source: 'gtrends', metric: 'brand\_interest', label: 'Brand interest',  
      value: value01, changeWk: wow, changeYr: yoy, raw, ts: weekEnd, reliability: gtr.reliability  
    });  
  }

  if (sem?.competitiveness \!= null) {  
    const { value01, raw } \= scale01(sem.competitionIndex);  
    signals.push({  
      source: 'semrush', metric: 'competitiveness', label: 'Competitive pressure',  
      value: value01, ts: weekEnd, raw, reliability: 'high'  
    });  
  }

  if (cal?.seasonalityFlag) {  
    signals.push({  
      source: 'calendar', metric: 'seasonality', label: cal.label,  
      value: cal.weight, ts: weekEnd, raw: cal, reliability: 'high'  
    });  
  }

  // Annotations (compact bullets used everywhere)  
  const annotations: string\[\] \= \[\];  
  const dem \= signals.find(s=\>s.metric==='demand\_index' || s.metric==='category\_interest');  
  if (dem?.changeWk \!= null) {  
    if (dem.changeWk \> 0.10) annotations.push('Category demand is rising strongly WoW.');  
    if (dem.changeWk \< \-0.10) annotations.push('Category demand fell notably WoW.');  
  }  
  const comp \= signals.find(s=\>s.metric==='competitiveness');  
  if (comp && (comp.value ?? 0\) \> 0.7) annotations.push('Competitive pressure is high this week.');

  return {  
    weekEnd, geo, category: input.category ?? 'unspecified',  
    brandTerms, categoryTerms,  
    signals, annotations  
  };  
}

**Helpers (`normalizeIndex`, `scale01`)** compute 0..1 scaling and deltas with a 52w window and small epsilon to avoid div/0.

---

## **8\) LLM Context Pack (compact prompt feeding)**

Create a **strict, small** JSON fed to the LLM alongside your report DTO:

{  
  "weekEnd": "2025-10-12",  
  "geo": "US",  
  "category": "construction crm",  
  "external": {  
    "demand\_index": { "value": 0.72, "changeWk": 0.14, "changeYr": 0.21, "source": "semrush" },  
    "category\_interest": { "value": 0.69, "changeWk": 0.12, "changeYr": 0.18, "source": "gtrends" },  
    "brand\_interest": { "value": 0.31, "changeWk": \-0.04, "changeYr": 0.05, "source": "gtrends" },  
    "competitiveness": { "value": 0.77, "source": "semrush" },  
    "seasonality": { "value": 1.0, "label": "Pre-holiday demand", "source": "calendar" }  
  },  
  "notes": \[  
    "Category demand is rising strongly WoW.",  
    "Competitive pressure is high this week."  
  \]  
}

**LLM instruction snippet** (prepend to your existing prompt):

“When forming insights/recommendations, incorporate `external.demand_index`, `category_interest`, and `seasonality`. If demand ↑ and competitiveness ↑, weigh budget shifts toward high-intent channels; if demand ↓ and brand\_interest ↓, highlight nurture/retargeting. When reliability is ‘gathering/limited’, avoid definitive claims.”

---

## **9\) How this affects Specs \#1–\#3**

* **Reliability Warnings (Spec \#1):**  
  * If `seasonality.value` is high → add `EXTERNAL_EVENT` info warning.  
  * If `competitiveness > 0.7` **and** CVR drops → add caution note “Competitor surge likely affecting CVR.”  
* **Auto-Confidence (Spec \#2):**  
  * If **demand volatility** (σ over 4w) is high, slightly reduce confidence (e.g., −5 to −10).  
  * If **coverage** is good but external swings are big → keep confidence moderate rather than high.  
* **Zero-Lead Handling (Spec \#3):**  
  * If `brand_interest < 0.2` and `demand_index < 0.3`, explain zero leads as a **market lull** (not tracking failure), but still show “Gathering data.”

---

## **10\) UI & PDF**

* **“External Signals” strip** under Executive Summary:  
  * Chips: `Demand ↑14% WoW`, `Competitiveness High`, `Seasonality: Pre-holiday`  
* **Forecast header**: tiny note “Adjusted for rising demand” (if applicable).  
* **PDF**: single-line bullets from `annotations` (keep within 2–3 lines; use bounded callout style).

---

## **11\) Caching, Rate Limits, Failover**

* Cache `ExternalContextPack` per `(orgId, weekEnd)` for 24–72h.  
* Respect SEMrush/Trends rates; queue if needed (simple in-memory throttle or Redis).  
* On **source failure**, mark `reliability='low'` and omit hard claims; never block report generation.

---

## **12\) Privacy & Controls**

* Store only **aggregated** signals (normalized values and small raw excerpts).  
* Per-org **toggle**: `external.enabled` and per-source switches.  
* Redact vendor raw payloads in logs; keep API keys server-only.

---

## **13\) QA Checklist**

* Trends/SEMrush returned → normalized 0..1 with valid WoW/YoY.  
* Reliability “low” when data sparse; copy softens accordingly.  
* Annotations render in web & PDF; no overflow.  
* LLM outputs reference external signals correctly (spot-check a few prompts).  
* Rate limits respected; cache hit on subsequent runs in the same week.

---

## **14\) Future Enhancements (nice-to-haves)**

* **Category auto-discovery** from site text or existing campaigns.  
* **Competitor creative shifts** (via Ads libraries) to annotate “new promo window.”  
* **CRPS-based** interval tuning using external volatility.  
* **Geo-weighted trends** if you have regional campaigns.

---

If you want, I can draft **TypeScript stubs** for `fetchSemrush`, `fetchGTrends`, and `computeCalendarFlags` with mocked responses and the `normalizeIndex/scale01` helpers so Codex can wire in real keys later.

Awesome — here are **drop-in TypeScript stubs** you can place under `src/external/` to fetch & normalize signals from **SEMrush**, **Google Trends**, **Moz**, **Ahrefs**, and **Similarweb** plus a **calendar/seasonality** helper. They’re production-oriented: typed inputs/outputs, sane error handling, normalization (0..1), and mock fallbacks so you can ship now and swap in real API calls later.

---

# **1\) Types & Normalizers — `src/external/types.ts`**

// src/external/types.ts  
export type Source \=  
  | 'semrush' | 'gtrends' | 'moz' | 'ahrefs' | 'similarweb'  
  | 'calendar' | 'curated';

export type SignalMetric \=  
  | 'demand\_index' | 'category\_interest' | 'brand\_interest'  
  | 'competitiveness' | 'visibility' | 'traffic\_share'  
  | 'seasonality';

export type Reliability \= 'high' | 'medium' | 'low';

export type SeriesPoint \= { ts: string; value: number }; // weekly or daily

export type ExternalSignal \= {  
  source: Source;  
  metric: SignalMetric;  
  label: string;  
  value: number | null;       // normalized 0..1 (or 0..100 for Some UIs – we keep 0..1 here)  
  changeWk?: number | null;   // WoW delta in normalized units (−1..+1)  
  changeYr?: number | null;   // YoY delta in normalized units (−1..+1)  
  raw?: Record\<string, unknown\>;  
  ts: string;                 // ISO week ending  
  reliability?: Reliability;  
};

export type ContextPackInput \= {  
  weekEnd: string;               // ISO date (week end)  
  geo?: string;                  // 'US', 'US-CA', etc.  
  domain?: string;               // client domain for domain-based APIs  
  brandTerms: string\[\];          // \["acme", "acme software"\]  
  categoryTerms: string\[\];       // \["construction crm", ...\]  
  category?: string;             // normalized taxonomy label  
};

export type FetcherOpts \= {  
  apiKey?: string;  
  rateLimitPerMin?: number;  
  timeoutMs?: number;  
};

export type NormalizeResult \= {  
  value01: number | null;  
  wow: number | null;  
  yoy: number | null;  
  window: { min: number; max: number } | null;  
};

export const clamp01 \= (x: number) \=\> Math.max(0, Math.min(1, x));

/\*\*  
 \* Normalizes a time series to 0..1 over a rolling window (default 52 points).  
 \* Returns current value (last point) scaled to 0..1 and simple WoW/YoY deltas in normalized units.  
 \*/  
export function normalizeIndex(series: SeriesPoint\[\], windowPoints \= 52): NormalizeResult {  
  if (\!series?.length) return { value01: null, wow: null, yoy: null, window: null };  
  const last \= series\[series.length \- 1\]?.value ?? null;  
  const prev \= series\[series.length \- 2\]?.value ?? null;  
  const yearAgo \= series\[series.length \- 53\]?.value ?? null;

  // window \= last N points (or full series if shorter)  
  const start \= Math.max(0, series.length \- windowPoints);  
  const win \= series.slice(start).map(p \=\> p.value).filter(v \=\> Number.isFinite(v));  
  if (\!win.length) return { value01: null, wow: null, yoy: null, window: null };

  const min \= Math.min(...win);  
  const max \= Math.max(...win);  
  const span \= Math.max(1e-9, max \- min); // prevent div/0

  const scale \= (v: number | null) \=\> (v \== null ? null : clamp01((v \- min) / span));

  const cur01 \= scale(last);  
  const prev01 \= scale(prev);  
  const yr01 \= scale(yearAgo);

  return {  
    value01: cur01,  
    wow: cur01 \!= null && prev01 \!= null ? cur01 \- prev01 : null,  
    yoy: cur01 \!= null && yr01 \!= null ? cur01 \- yr01 : null,  
    window: { min, max },  
  };  
}

/\*\* Simple linear scale 0..1 from a scalar (with optional clamp range). \*/  
export function scale01(value: number | null | undefined, min \= 0, max \= 100): { value01: number | null } {  
  if (value \== null || \!Number.isFinite(value)) return { value01: null };  
  const span \= Math.max(1e-9, max \- min);  
  return { value01: clamp01((value \- min) / span) };  
}

---

# **2\) SEMrush — `src/external/semrush.ts`**

// src/external/semrush.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from './types';  
import { normalizeIndex, scale01 } from './types';

/\*\* MOCK: Replace with real SEMrush REST calls. \*/  
async function mockSemrush(categoryTerms: string\[\], weekEnd: string) {  
  // Fake weekly volume index for last 60 weeks  
  const weeks \= 60;  
  const base \= Math.random() \* 50 \+ 50;  
  const series: SeriesPoint\[\] \= Array.from({ length: weeks }, (\_, i) \=\> ({  
    ts: new Date(Date.now() \- (weeks \- i) \* 7 \* 864e5).toISOString().slice(0, 10),  
    value: base \+ Math.sin(i / 3\) \* 15 \+ (i \* 0.3),  
  }));  
  const competitionIndex \= 62 \+ Math.random() \* 25; // 0..100-ish  
  return { categoryVolumeIdx: series, competitionIndex, weekEnd, raw: { terms: categoryTerms } };  
}

export async function fetchSemrush(  
  input: Pick\<ContextPackInput, 'categoryTerms' | 'weekEnd'\>,  
  opts: FetcherOpts \= {}  
): Promise\<ExternalSignal\[\]\> {  
  // TODO: use opts.apiKey and call real endpoints  
  const resp \= await mockSemrush(input.categoryTerms, input.weekEnd);

  const signals: ExternalSignal\[\] \= \[\];

  if (resp.categoryVolumeIdx?.length) {  
    const n \= normalizeIndex(resp.categoryVolumeIdx, 52);  
    signals.push({  
      source: 'semrush',  
      metric: 'demand\_index',  
      label: 'Search demand (category)',  
      value: n.value01,  
      changeWk: n.wow,  
      changeYr: n.yoy,  
      raw: { window: n.window, terms: input.categoryTerms },  
      ts: input.weekEnd,  
      reliability: 'high',  
    });  
  }

  if (resp.competitionIndex \!= null) {  
    const s \= scale01(resp.competitionIndex, 0, 100);  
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

---

# **3\) Google Trends — `src/external/gtrends.ts`**

// src/external/gtrends.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from './types';  
import { normalizeIndex } from './types';

/\*\* MOCK: Replace with real Google Trends library/API. \*/  
async function mockTrends(terms: string\[\], weeks \= 60): Promise\<SeriesPoint\[\]\> {  
  const base \= 40 \+ Math.random() \* 30;  
  return Array.from({ length: weeks }, (\_, i) \=\> ({  
    ts: new Date(Date.now() \- (weeks \- i) \* 7 \* 864e5).toISOString().slice(0, 10),  
    value: Math.max(0, base \+ Math.sin(i / 4\) \* 25 \+ (Math.random() \- 0.5) \* 10),  
  }));  
}

export async function fetchGTrends(  
  input: Pick\<ContextPackInput, 'brandTerms' | 'categoryTerms' | 'weekEnd' | 'geo'\>,  
  \_opts: FetcherOpts \= {}  
): Promise\<ExternalSignal\[\]\> {  
  // TODO: implement real Trends query per term; combine as median/mean  
  const \[catSeries, brandSeries\] \= await Promise.all(\[  
    mockTrends(input.categoryTerms),  
    mockTrends(input.brandTerms),  
  \]);

  const out: ExternalSignal\[\] \= \[\];

  if (catSeries.length) {  
    const n \= normalizeIndex(catSeries, 52);  
    out.push({  
      source: 'gtrends',  
      metric: 'category\_interest',  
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
    const n \= normalizeIndex(brandSeries, 52);  
    out.push({  
      source: 'gtrends',  
      metric: 'brand\_interest',  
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

---

# **4\) Moz (parity) — `src/external/moz.ts`**

// src/external/moz.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts } from './types';  
import { scale01 } from './types';

/\*\* MOCK: Replace with Moz API (domain authority, visibility, keyword difficulty). \*/  
async function mockMoz(domain?: string) {  
  return {  
    domainAuthority: 25 \+ Math.random() \* 50, // 0..100  
    keywordDifficulty: 30 \+ Math.random() \* 50, // 0..100  
    raw: { domain },  
  };  
}

export async function fetchMoz(  
  input: Pick\<ContextPackInput, 'domain' | 'weekEnd'\>,  
  \_opts: FetcherOpts \= {}  
): Promise\<ExternalSignal\[\]\> {  
  const data \= await mockMoz(input.domain);  
  const signals: ExternalSignal\[\] \= \[\];

  const da \= scale01(data.domainAuthority, 0, 100);  
  signals.push({  
    source: 'moz',  
    metric: 'visibility',  
    label: 'Domain visibility (Moz DA)',  
    value: da.value01,  
    ts: input.weekEnd,  
    raw: { domainAuthority: data.domainAuthority, domain: input.domain },  
    reliability: 'medium',  
  });

  const kd \= scale01(data.keywordDifficulty, 0, 100);  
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

---

# **5\) Ahrefs (parity) — `src/external/ahrefs.ts`**

// src/external/ahrefs.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts } from './types';  
import { scale01 } from './types';

/\*\* MOCK: Replace with Ahrefs API (DR, traffic, keywords). \*/  
async function mockAhrefs(domain?: string) {  
  return {  
    domainRating: 20 \+ Math.random() \* 60, // 0..100  
    competitionIndex: 0.4 \+ Math.random() \* 0.4, // 0..1-ish  
    raw: { domain },  
  };  
}

export async function fetchAhrefs(  
  input: Pick\<ContextPackInput, 'domain' | 'weekEnd'\>,  
  \_opts: FetcherOpts \= {}  
): Promise\<ExternalSignal\[\]\> {  
  const data \= await mockAhrefs(input.domain);  
  const out: ExternalSignal\[\] \= \[\];

  const dr \= scale01(data.domainRating, 0, 100);  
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

---

# **6\) Similarweb Category Index — `src/external/similarweb.ts`**

// src/external/similarweb.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from './types';  
import { normalizeIndex } from './types';

/\*\* MOCK: Replace with Similarweb Category API (traffic index per category). \*/  
async function mockSimilarweb(category: string | undefined): Promise\<SeriesPoint\[\]\> {  
  const weeks \= 60;  
  const base \= 70 \+ Math.random() \* 20;  
  return Array.from({ length: weeks }, (\_, i) \=\> ({  
    ts: new Date(Date.now() \- (weeks \- i) \* 7 \* 864e5).toISOString().slice(0, 10),  
    value: base \+ Math.cos(i / 3\) \* 18 \+ (Math.random() \- 0.5) \* 8,  
  }));  
}

export async function fetchSimilarweb(  
  input: Pick\<ContextPackInput, 'category' | 'weekEnd'\>,  
  \_opts: FetcherOpts \= {}  
): Promise\<ExternalSignal\[\]\> {  
  const series \= await mockSimilarweb(input.category);  
  const n \= normalizeIndex(series, 52);

  return \[{  
    source: 'similarweb',  
    metric: 'traffic\_share',  
    label: 'Category traffic index (Similarweb)',  
    value: n.value01,  
    changeWk: n.wow,  
    changeYr: n.yoy,  
    raw: { category: input.category, window: n.window },  
    ts: input.weekEnd,  
    reliability: 'medium',  
  }\];  
}

---

# **7\) Calendar / Seasonality — `src/external/calendar.ts`**

// src/external/calendar.ts  
import type { ExternalSignal } from './types';

const HOLIDAYS\_US \= \[  
  // minimal sample; extend with a real holiday lib or CSV  
  { label: 'Thanksgiving Week', isoWeeks: \['2025-11-23','2025-11-30'\] },  
  { label: 'Black Friday / Cyber Monday', isoWeeks: \['2025-11-30'\] },  
  { label: 'Christmas Week', isoWeeks: \['2025-12-21','2025-12-28'\] },  
\];

export function computeCalendarFlags(weekEndISO: string, geo \= 'US'): ExternalSignal\[\] {  
  if (geo \!== 'US') return \[\];  
  const hit \= HOLIDAYS\_US.find(h \=\> h.isoWeeks.includes(weekEndISO));  
  if (\!hit) return \[\];  
  return \[{  
    source: 'calendar',  
    metric: 'seasonality',  
    label: hit.label,  
    value: 1.0,  
    ts: weekEndISO,  
    reliability: 'high',  
    raw: { geo, weekEndISO },  
  }\];  
}

---

# **8\) Pack Builder (merge all sources) — `src/external/buildContextPack.ts`**

// src/external/buildContextPack.ts  
import type { ContextPackInput, ExternalSignal } from './types';  
import { fetchSemrush } from './semrush';  
import { fetchGTrends } from './gtrends';  
import { fetchMoz } from './moz';  
import { fetchAhrefs } from './ahrefs';  
import { fetchSimilarweb } from './similarweb';  
import { computeCalendarFlags } from './calendar';

export type ExternalContextPack \= {  
  weekEnd: string;  
  geo?: string;  
  category?: string;  
  brandTerms: string\[\];  
  categoryTerms: string\[\];  
  signals: ExternalSignal\[\];  
  annotations: string\[\];  
};

export async function buildExternalContextPack(input: ContextPackInput): Promise\<ExternalContextPack\> {  
  const { weekEnd, geo, category, brandTerms, categoryTerms, domain } \= input;

  const \[sem, gtr, moz, ahrefs, sw\] \= await Promise.all(\[  
    fetchSemrush({ categoryTerms, weekEnd }),  
    fetchGTrends({ brandTerms, categoryTerms, weekEnd, geo }),  
    fetchMoz({ domain, weekEnd }),  
    fetchAhrefs({ domain, weekEnd }),  
    fetchSimilarweb({ category, weekEnd }),  
  \]);

  const cal \= computeCalendarFlags(weekEnd, geo);

  const signals \= \[...sem, ...gtr, ...moz, ...ahrefs, ...sw, ...cal\];

  // Simple annotations (compact bullets)  
  const annotations: string\[\] \= \[\];  
  const catDemand \= signals.find(s \=\> s.metric \=== 'demand\_index' || s.metric \=== 'category\_interest');  
  if (catDemand?.changeWk \!= null) {  
    if (catDemand.changeWk \> 0.12) annotations.push('Category demand rising strongly WoW.');  
    else if (catDemand.changeWk \< \-0.12) annotations.push('Category demand fell notably WoW.');  
  }  
  const comp \= signals.find(s \=\> s.metric \=== 'competitiveness');  
  if ((comp?.value ?? 0\) \> 0.7) annotations.push('Competitive pressure is high.');  
  if (signals.some(s \=\> s.metric \=== 'seasonality')) annotations.push('Seasonal event likely impacts performance.');

  return { weekEnd, geo, category, brandTerms, categoryTerms, signals, annotations };  
}

---

# **9\) Example usage (server)**

// server/report/buildReport.ts  
import { buildExternalContextPack } from '@/external/buildContextPack';

export async function buildReportDTO(params: {  
  orgId: string;  
  weekEnd: string;  
  geo?: string;  
  domain?: string;  
  brandTerms: string\[\];  
  categoryTerms: string\[\];  
  category?: string;  
}) {  
  const external \= await buildExternalContextPack({  
    weekEnd: params.weekEnd,  
    geo: params.geo ?? 'US',  
    domain: params.domain,  
    brandTerms: params.brandTerms,  
    categoryTerms: params.categoryTerms,  
    category: params.category,  
  });

  // attach to your existing report dto  
  return {  
    // ... your existing fields  
    external, // consumed by reliability \+ LLM prompt \+ PDF  
  };  
}

---

# **10\) Notes on wiring real APIs (when ready)**

* **SEMrush**: use the *Analytics* endpoints for keywords & competitors. Aggregate multiple category terms by mean/median. Respect rate limits; cache weekly.

* **Google Trends**: use a Trends client library (node) to fetch `interest_over_time`. Combine multi-term series via median (robust to outliers).

* **Moz/Ahrefs**: fetch DR/DA and KD/competition. Normalize to 0..1 with `scale01(value, 0, 100)`.

* **Similarweb**: category traffic/engagement index; normalize with `normalizeIndex` over 52 weeks.

* **Calendar**: replace the stub with `date-holidays` or a small CSV per region.

---

# **11\) How this feeds the LLM**

From your report builder, synthesize a minimal “context block”:

export function toLLMExternalContext(pack: ExternalContextPack) {  
  const pick \= (metric: string) \=\> pack.signals.find(s \=\> s.metric \=== metric);  
  const obj \= (s?: ExternalSignal | undefined) \=\> s ? {  
    value: s.value, changeWk: s.changeWk ?? null, changeYr: s.changeYr ?? null, source: s.source  
  } : null;

  return {  
    weekEnd: pack.weekEnd,  
    geo: pack.geo,  
    category: pack.category,  
    external: {  
      demand\_index: obj(pick('demand\_index')),  
      category\_interest: obj(pick('category\_interest')),  
      brand\_interest: obj(pick('brand\_interest')),  
      competitiveness: obj(pick('competitiveness')),  
      traffic\_share: obj(pick('traffic\_share')),  
      seasonality: obj(pick('seasonality')),  
    },  
    notes: pack.annotations,  
  };  
}

Use this JSON in your prompt alongside the core metrics so the model can explain *why* it’s recommending budget shifts or caution.

---

If you’d like, I can also add **tiny Jest tests** for `normalizeIndex/scale01` and a **mock snapshot** for `buildExternalContextPack()` to lock behavior before plugging in real APIs.

