# **CSV Export Spec — BenchBot Reports (Data-Heavy, Web↔PDF Parity)**

**Owner:** Tyler Sparks  
 **Date:** 2025-10-11  
 **Status:** Draft for Codex Implementation  
 **Scope:** Produce a data-focused CSV export that captures all relevant information from the **Web report** and **PDF report**, aligned to the shared `ClientReportV2` DTO (§4 in the parity spec). The CSV prioritizes completeness and machine-readability over visuals.

---

## **1\) Objectives**

* **Full fidelity data export:** Include KPIs, deltas, confidence scores/factors, insights, warnings, forecasts (p10/p50/p90 by date), anomalies, change-points, recommendations, and methodology notes.  
* **Analysis-friendly:** Clean, wide/long schemas suitable for Excel, Google Sheets, BI tools, and Python/R.  
* **Deterministic:** Stable headers, consistent types, ISO dates, and explicit units.  
* **Private & safe:** No raw PII; aggregated/statistics only (consistent with LLM boundary).

---

## **2\) Export Artifacts**

We will generate a **ZIP** containing up to **five** CSV files to avoid overly-wide single sheets and to preserve normalized relationships.

1. `report_meta.csv` — one row per report (header details).  
2. `kpis.csv` — metric values for current/previous windows and deltas.  
3. `forecasts.csv` — time-indexed quantiles and related diagnostics.  
4. `recommendations.csv` — recommendation text \+ confidence and evidence.  
5. `quality_and_methodology.csv` — warnings/anomalies/change-points/methodology notes.

Rationale: A single mega-CSV becomes unwieldy; the normalized ZIP mirrors how analysts typically work.

---

## **3\) File-Level Conventions**

* **Encoding:** UTF-8, Unix line endings (`\n`).  
* **Delimiter:** Comma; quote fields with embedded commas using `"` per RFC 4180\.  
* **Nulls:** Empty string for text, blank for numbers; no `NA` or `null` strings.  
* **Booleans:** `true`/`false` (lowercase).  
* **Dates:** ISO-8601 (`YYYY-MM-DD`), DateTime with `Z` if needed.  
* **Currencies:** Raw numeric (e.g., `1234.56`), **no symbols**; currency code column if multi-currency is ever supported.  
* **Percentages:** Store as decimal fractions (e.g., `0.034` for 3.4%).

---

## **4\) Schemas**

### **4.1 `report_meta.csv`**

One row per export; keys allow join to other tables via `report_id`.

| Column | Type | Notes |
| ----- | ----- | ----- |
| report\_id | string | Stable id shown in PDF footer. |
| client\_name | string | Display name. |
| client\_slug | string | Safe slug used in filenames. |
| created\_at | datetime | ISO timestamp of report generation. |
| timezone | string | IANA tz. |
| period\_label | string | e.g., `Last 7 days` / `Week of 2025-10-04`. |
| week\_start | date | Previous period start. |
| week\_end | date | Current period end. |
| has\_forecasts | boolean | True if forecast blocks present. |
| notes\_present | boolean | True if analyst notes present. |

### **4.2 `kpis.csv`**

One row per metric per report.

| Column | Type | Notes |
| ----- | ----- | ----- |
| report\_id | string | FK → meta. |
| metric | enum | `Spend, Impressions, Clicks, Leads, Conversions, CTR, CVR, CPC, CPL, CPM`. |
| current\_value | number | Numeric, units implied by metric. |
| previous\_value | number | Numeric. |
| change\_fraction | number | `(current-previous)/previous` (decimal). |
| trend | enum | `up`/`down`/`flat`. |
| confidence\_score | integer | 0–100 (from Confidence Engine where applicable). |
| confidence\_level | enum | `Low`/`Moderate`/`High`. |
| factors\_volume | number | 0–1 (optional). |
| factors\_stability | number | 0–1 (optional). |
| factors\_recency | number | 0–1 (optional). |
| factors\_anomalies | number | 0–1 (penalty). |
| factors\_backtest\_quality | number | 0–1 (if forecasts exist). |
| factors\_forecast\_agreement | number | 0–1 (if forecasts exist). |

### **4.3 `forecasts.csv`**

One row per **date × metric** with quantiles and diagnostics. If multiple horizons/metrics exist, all are appended.

| Column | Type | Notes |
| ----- | ----- | ----- |
| report\_id | string | FK → meta. |
| metric | enum | `spend`/`leads`/`conversions` (lowercase to match DTO). |
| horizon\_days | integer | 7/14/28, etc. |
| date | date | Forecast target date. |
| q10 | number | P10. |
| q50 | number | P50 (median). |
| q90 | number | P90. |
| backtest\_sMAPE | number | Optional, report-level value repeated for row-join convenience. |
| backtest\_mae | number | Optional. |
| coverage\_p90 | number | Optional. |
| change\_point | boolean | True if date is a change-point for this metric. |
| anomaly | boolean | True if date flagged anomaly in training/holdout. |

*Quantiles & Diagnostics*  
- `q10/q50/q90` now come directly from the forecasting service’s residual analysis (Bayesian-like bounds using historic error standard deviation per metric).  
- `backtest_sMAPE` and `backtest_mae` record one-step-ahead validation over the trailing two weeks for the selected predictor.  
- `coverage_p90` captures the percentage of backtest observations that fell inside the Q10–Q90 band.  
- `change_point` is flagged when recent averages shift by ≥20% relative to the prior window or when residual spikes exceed 2.5σ; `anomaly` denotes >3σ outliers in the latest observed data.

### **4.4 `recommendations.csv`**

One row per recommendation.

| Column | Type | Notes |
| ----- | ----- | ----- |
| report\_id | string | FK → meta. |
| horizon | enum | `immediate`/`short_term`/`mid_term`. |
| title | string | Recommendation title. |
| action\_1..action\_5 | string | Up to 5 actions; leave blanks if fewer. |
| success\_metric | string | e.g., `Reduce CPL by 15% in 14 days`. |
| confidence\_score | integer | 0–100. |
| confidence\_level | enum | `Low`/`Moderate`/`High`. |
| evidence\_streak | string | Free text summary. |
| evidence\_interval | string | e.g., `P50 aligned; coverage 0.88`. |
| evidence\_cvr | string | e.g., `CVR stable ±5%`. |

### **4.5 `quality_and_methodology.csv`**

This table combines warnings, anomalies, change-points, and methodology notes with a `type` column.

| Column | Type | Notes |
| ----- | ----- | ----- |
| report\_id | string | FK → meta. |
| type | enum | `warning`/`anomaly`/`change_point`/`methodology`. |
| date | date | For anomaly/change-point; empty for general warnings/methodology. |
| metric | string | If applicable (e.g., `CVR`, `spend`). |
| code | string | Short code (e.g., `LOW_SAMPLE`, `CTR_CVR_DIVERGENCE`). |
| message | string | Human-readable description. |
| details | string | Optional, free text (e.g., thresholds, counts). |

---

## **5\) API & Routing**

* **New endpoint:** `POST /api/generate-report-csv`  
  * Request body mirrors `generate-report.ts` (multipart CSV \+ fields) or accepts a `report_id` to re-export from cache.  
  * Response: `application/zip` with the five CSVs, plus JSON fallback if `Accept: application/json` (returns presigned URL / base64 string).

**TypeScript signature (server):**

export type CsvExportResponse \= {

  success: true;

  filename: string;                // e.g., acme-inc\_2025-10-11\_BenchBot\_Report.zip

  contentType: "application/zip";

  base64?: string;                 // optional if returning inline

};

---

## **6\) Transformation Logic (DTO → CSV)**

* Base input: **ClientReportV2** (see parity spec).  
* Create `toCsvArtifacts(report: ClientReportV2): CsvArtifact[]` where each artifact is `{ name: string; rows: string[][] }`.  
* **Formatting**  
  * Numbers: use shared `formatRaw()` (no symbols, fixed decimals where appropriate, avoid localized commas).  
  * Dates: keep ISO from DTO.  
  * Text: strip newlines or convert to `\n` to preserve CSV consistency.
  * Forecast diagnostics: reuse `forecasting_data.trend_projections[*].quantiles` plus backtest stats (`sMAPE`, `MAE`, coverage) when present; fall back to confidence-derived spreads only if diagnostics missing.

---

## **7\) Starter Code (extracts)**

### **7.1 CSV writer**

export function toCsv(rows: (string|number|boolean|null|undefined)\[\]\[\]): string {

  return rows.map(r \=\> r.map(v \=\> {

    const s \= v==null ? "" : String(v);

    return /\[",\\n\]/.test(s) ? \`"${s.replaceAll('"', '""')}"\` : s;

  }).join(",")).join("\\n") \+ "\\n";

}

### **7.2 Artifact bundler (ZIP)**

import JSZip from "jszip";

export async function toZip(artifacts: {name:string, csv:string}\[\]) {

  const zip \= new JSZip();

  artifacts.forEach(a \=\> zip.file(a.name, a.csv));

  const blob \= await zip.generateAsync({ type: "nodebuffer" });

  return blob; // send with content-type application/zip

}

### **7.3 Safe number formatting**

export const formatRaw \= (n?: number|null) \=\>

  (n==null || Number.isNaN(n)) ? "" : String(Number(n));

---

## **8\) Acceptance Criteria**

* **Completeness:** All sections present when available; empty tables still include headers.  
* **Joinability:** All rows include `report_id` and other keys as defined; analysts can join across files.  
* **Determinism:** Given the same DTO, CSV bytes are identical (ignoring archive timestamp).  
* **No PII:** Export contains only aggregated/statistical data.  
* **Performance:** ZIP built under 1s for typical 28-day forecasts; under 5s for 365-day horizons.  
* **Validation:** CI test compares CSV headers to schema; sample fixtures diff against golden outputs.

---

## **9\) QA Scenarios**

* Report with **no forecasts** → `forecasts.csv` contains only header row.  
* Report with **\>28-day horizons** → large `forecasts.csv` verified; Excel open test.  
* Many recommendations with long action lists → columns fill with blanks past 5\.  
* Numerous warnings/anomalies → `quality_and_methodology.csv` pagination doesn’t exist (flat table), but row count matches DTO.

---

## **10\) Security & Privacy**

* No raw row-level data exported.  
* Enforce auth (x-api-key or session) on CSV endpoint; rate limit downloads.  
* ZIP filenames follow the same convention as PDF (`${client_slug}_${YYYY-MM-DD}_BenchBot_Report.zip`).  
* Optional presigned URL expiry (e.g., 24h) for large files.

---

## **11\) Rollout Plan**

1. Implement DTO→CSV transformers and artifact bundling.  
2. Wire new API route and reuse existing parsing/caching flow.  
3. Add unit tests for each CSV schema; golden sample ZIPs in repo.  
4. Add a **Download CSV** button next to the PDF download in the UI.  
5. Gather feedback from marketing partner; iterate on columns as needed.

---

## **12\) Example Rows (Mock Data for Verification)**

**Scenario:** Client “Acme Inc.” weekly report with 28‑day leads forecast.

### **12.1 `report_meta.csv`**

report\_id,client\_name,client\_slug,created\_at,timezone,period\_label,week\_start,week\_end,has\_forecasts,notes\_present

rpt\_1728662400\_XYZ,Acme Inc.,acme-inc,2025-10-11T15:00:00Z,America/Denver,Last 7 days,2025-10-04,2025-10-11,true,true

### **12.2 `kpis.csv`**

report\_id,metric,current\_value,previous\_value,change\_fraction,trend,confidence\_score,confidence\_level,factors\_volume,factors\_stability,factors\_recency,factors\_anomalies,factors\_backtest\_quality,factors\_forecast\_agreement

rpt\_1728662400\_XYZ,Spend,3150.25,2810.10,0.121,up,78,Moderate,0.85,0.70,0.60,0.05,0.80,0.75

rpt\_1728662400\_XYZ,Impressions,128500,119200,0.078,up,,,

rpt\_1728662400\_XYZ,Clicks,3650,3410,0.070,up,,,

rpt\_1728662400\_XYZ,Leads,242,205,0.180,up,84,High,0.90,0.76,0.68,0.00,0.86,0.82

rpt\_1728662400\_XYZ,Conversions,198,176,0.125,up,82,High,0.88,0.73,0.65,0.00,0.85,0.80

rpt\_1728662400\_XYZ,CTR,0.0284,0.0286,-0.007,flat,70,Moderate,0.80,0.66,0.55,0.05,,

rpt\_1728662400\_XYZ,CVR,0.0542,0.0518,0.046,up,82,High,0.88,0.74,0.62,0.00,,

rpt\_1728662400\_XYZ,CPC,0.863,0.824,0.047,down,,,

rpt\_1728662400\_XYZ,CPL,13.017,13.707,-0.050,down,76,Moderate,0.90,0.69,0.60,0.00,0.83,0.79

rpt\_1728662400\_XYZ,CPM,24.509,23.572,0.040,up,,,

*(Empty fields intentionally left blank per spec.)*

### **12.3 `forecasts.csv`**

report\_id,metric,horizon\_days,date,q10,q50,q90,backtest\_sMAPE,backtest\_mae,coverage\_p90,change\_point,anomaly

rpt\_1728662400\_XYZ,leads,28,2025-10-12,19,25,31,0.14,3.2,0.88,false,false

rpt\_1728662400\_XYZ,leads,28,2025-10-13,19,25,31,0.14,3.2,0.88,false,false

rpt\_1728662400\_XYZ,leads,28,2025-10-14,20,25,31,0.14,3.2,0.88,false,false

rpt\_1728662400\_XYZ,leads,28,2025-10-15,20,25,32,0.14,3.2,0.88,true,false

rpt\_1728662400\_XYZ,leads,28,2025-10-16,20,26,32,0.14,3.2,0.88,false,false

### **12.4 `recommendations.csv`**

report\_id,horizon,title,action\_1,action\_2,action\_3,action\_4,action\_5,success\_metric,confidence\_score,confidence\_level,evidence\_streak,evidence\_interval,evidence\_cvr

rpt\_1728662400\_XYZ,immediate,Increase budget \+10% on Campaign A,"Raise daily cap by $150","Maintain current bids","Monitor CPL daily","Pause low CVR ad sets","Set alert at CPL\>P90","Keep CPL ≤ $14 over next 14 days",87,High,"3 weeks of \+18% leads","P50 aligned; coverage 0.88","CVR stable ±5%"

rpt\_1728662400\_XYZ,short\_term,Landing page speed test,"Implement CDN","Compress hero images","Defer non-critical JS",,,"Improve CVR by 10% in 21 days",72,Moderate,"CTR steady; CVR soft","P10 near target; watch downside","CVR variance moderate"

### **12.5 `quality_and_methodology.csv`**

report\_id,type,date,metric,code,message,details

rpt\_1728662400\_XYZ,warning,,,LOW\_SAMPLE,"Some ad sets \< 50 clicks; CVR uses Bayesian smoothing","alpha=1; beta=20"

rpt\_1728662400\_XYZ,anomaly,2025-10-03,spend,SPEND\_SPIKE,"Spend doubled day-over-day; excluded from aggregates","residual\>3×MAD"

rpt\_1728662400\_XYZ,change\_point,2025-09-15,leads,CREATIVE\_SWITCH,"Detected structural change (new creative launch)",

rpt\_1728662400\_XYZ,methodology,,CVR,CVR\_METHOD,"CVR \= conversions/clicks; smoothed for low volume","winsorized p1–p99"

**How to verify in Sheets:**

1. Import all five CSVs, ensure UTF‑8 and comma delimiter.  
2. VLOOKUP/INDEX‑MATCH on `report_id` to join meta → KPIs/forecasts/recommendations.  
3. Check that KPI `change_fraction` equals `(current-previous)/previous`.  
4. Confirm that a forecast date marked `change_point=true` (2025‑10‑15) aligns with notes in `quality_and_methodology.csv` (2025‑09‑15 change-point explains a later effect).

Added\! I appended realistic example rows for each CSV in the spec:

* `report_meta.csv` — single row with report context.  
* `kpis.csv` — multiple metrics with changes and confidence factors.  
* `forecasts.csv` — 28-day leads forecast with quantiles and a sample change-point.  
* `recommendations.csv` — immediate and short-term examples with evidence.  
* `quality_and_methodology.csv` — warnings, anomaly, change-point, and methodology entries.

There’s also a quick “How to verify in Sheets” checklist so Codex can sanity-check joins and calculations. Want me to generate a tiny mock ZIP from these rows so your team can test the UI download flow?
