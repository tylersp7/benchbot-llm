Short answer: right now your “external signals” are coming from stubs/seeds (what we’ve been inserting into ext_fetch_runs, ext_series_points, and ext_signals). The live adapters are feature-flagged off and not hitting paid vendors yet. That means you’re safe to ship—and you can keep shipping—without SEMrush/Moz/Ahrefs keys.

If you want a cheaper bridge until you scale, here’s a practical plan that keeps your reports valuable while costs stay near-zero.


---

How it works today (so you’re clear)

Data path: cron populates normalized demo values (our seeds) → ext_signals → linked to reports via report_signal_links.

Feature flags:

EXTERNAL_LIVE_FETCH = off → use stubs only

EXTERNAL_ADVANCED = off → CRPS tuning/geo weighting available but not required


Impact: No vendor spend; reports show signals based on internal data and our free proxies if you add them.



---

Cheaper Workarounds (drop-in, vendor-free or low-cost)

1) Free/near-free external proxies

Use these now; they’re reliable and compliant.

A) Google Trends (free)

Signals: category_interest, brand_interest (weekly).

Notes: No key required. Use your existing Trends proxy or pytrends/gtrends server-side.

Cost: $0.


B) Wikipedia Pageviews (free)

Signals: Industry/brand awareness proxy via article pageviews.

API: Wikimedia REST /metrics/pageviews/per-article/...

Normalize to 0..1 by 52-week min/max.


Cost: $0.


C) GDELT News Volume (free)

Signals: Category buzz / news shocks.

Count weekly mentions of your terms in GDELT 2.0; normalize counts.


Cost: $0.


D) Google Public Holidays + Calendar (free)

Signals: seasonality flags (pre-holiday, tax season, etc.).

Cost: $0.


> These four cover the “demand & seasonality” story well enough for early customers.




---

2) “Internal-only” competitiveness & demand (no vendor)

You can extract decent external-like signals from your own performance:

Internal demand index: normalize impressions and non-brand clicks WoW/YoY → demand_index.

Internal competitiveness: derive from avg CPC and auction insights (if/when you ingest them), or as a proxy: CPC trend + CTR compression.


These are free and often correlate with what paid tools would say.


---

3) Low-cost APIs if you really want SERP-ish data

If you must bring in some search data cheaply before SEMrush/Ahrefs:

Google Ads Keyword Planner (if you manage or can connect a client’s Ads account) → monthly volume & auction insights at $0 (access, not spend).

DataForSEO (pay-as-you-go, cents per request) → keyword volume/SERP features.

SerpAPI (pay-tier, cheaper than full SEO suites) → count SERP features/competitors.


All of these should be behind the same adapter interface you already have, so you can swap in the “real” vendors later.


---

Implementation spec: “Cheap Mode” (use now)

A) Config & flags

EXTERNAL_MODE=cheap (values: stub|cheap|live)

CHEAP_SOURCES=gtrends,wikipedia,gdelt,calendar,internal


// lib/external/resolveMode.ts
export function resolveExternalMode() {
  return process.env.EXTERNAL_MODE ?? 'stub';
}
export function enabledCheapSources(): string[] {
  return (process.env.CHEAP_SOURCES ?? 'gtrends,wikipedia,calendar').split(',');
}

B) Cheap adapters (all server-side)

Create lightweight adapters that return normalized ExternalResult.

lib/external/cheap/wikipedia.ts – pageviews → series & demand_index

lib/external/cheap/gdelt.ts – news counts → category_interest bump / annotations

lib/external/cheap/calendar.ts – seasonality flags

Reuse your existing gtrends adapter (already free)


Each should:

1. Fetch weekly data for last 8–52 weeks.


2. Normalize 0..1 across the window.


3. Compute changeWk (relative within the window).


4. Persist via your existing save path (ext_fetch_runs → ext_series_points → ext_signals).



C) Ingest path wiring

In /api/cron/fetch-externals (or your existing external cron):

const mode = resolveExternalMode();
if (mode === 'stub') return seedStubSignals(...);
if (mode === 'cheap') {
  const sources = enabledCheapSources();
  if (sources.includes('gtrends')) await fetchAndSaveGTrends(...);
  if (sources.includes('wikipedia')) await fetchAndSaveWikipedia(...);
  if (sources.includes('gdelt')) await fetchAndSaveGdelt(...);
  if (sources.includes('calendar')) await fetchAndSaveCalendar(...);
  if (sources.includes('internal')) await buildAndSaveInternalProxies(...);
}
if (mode === 'live') await runLiveVendors(...);

D) Cost guards (so it stays cheap)

Caching: 24h KV cache by {source, terms, week_end} key; don’t re-fetch.

Sampling: cap to top N categories/brands per org (e.g., 3) until you scale.

Backoff: respect vendor rate limits (Trends has soft regional throttles).

Budget: env like EXTERNAL_DAILY_MAX_CALLS=500 with a simple counter in Redis/KV.


E) DTO impact

No changes: you already consume ext_signals normalized values. Just ensure label clearly indicates the source (e.g., “Google Trends (category)”, “Wikipedia Pageviews (brand)”).


---

Testing & Observability

Unit tests for each cheap adapter with fixture JSON (Wikimedia/GDELT/Trends).

Integration: run cron in cheap mode → verify ext_fetch_runs/ext_signals rows created, linked to report.

Telemetry: log evt:'external_fetch' with {source, orgId, ms, cached:true|false} to your log drain.

Admin card: show which sources contributed to a report week (helps explainability).



---

When you do want to switch on expensive vendors

Set EXTERNAL_MODE=live and add keys to Vercel.

Keep exact same normalization and table flow; only the adapter changes.

Add per-vendor budgets: SEMRUSH_MAX_DAILY, MOZ_MAX_DAILY, etc., so you never get bill-spiked.



---

TL;DR next steps for you

1. Keep EXTERNAL_MODE='stub' in prod today (no spend).


2. Merge “cheap mode” with Trends + Wikipedia + Calendar (all free).


3. (Optional) Add GDELT—also free.


4. If you need SERP volume, try Keyword Planner first (free with an Ads acct).


5. Only then consider DataForSEO/SerpAPI (small $) and later SEMrush/Moz/Ahrefs.



If you want, I can draft the exact adapter files for Wikipedia/GDELT (TypeScript + normalization) and a tiny KV cache wrapper so Codex can drop them straight in.

