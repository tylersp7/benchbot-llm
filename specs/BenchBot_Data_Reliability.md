# **BenchBot — Data Reliability Warnings Spec (Spec \#1)**

## **1\) Goal**

Proactively warn users when metrics/insights shouldn’t be trusted yet (low sample, missing data, likely external skew). Warnings must appear in both the **website report** and **PDF**, and be machine-readable for downstream logic.

## **2\) Scope**

* Applies to KPI blocks (CTR, CVR, CPL, CPC, CPM, Leads, Conversions, Spend), Forecasts, and Recommendations.  
* Runs **before** forecasting and confidence scoring.  
* Adds warnings to the DTO; renderers only display.

## **3\) DTO Additions**

Extend `ClientReportV2`:

type ReliabilityWarning \= {  
  code:  
    | 'LOW\_CLICKS'  
    | 'LOW\_CONVERSIONS'  
    | 'NO\_LEADS'  
    | 'DATA\_GAP'  
    | 'OUTLIER\_VARIANCE'  
    | 'EXTERNAL\_EVENT'  
    | 'TRACKING\_SUSPECT'  
    | 'SHORT\_WINDOW';  
  level: 'info' | 'caution' | 'critical';  
  message: string;          // human-readable  
  details?: Record\<string, unknown\>; // e.g., {clicks:47, minClicks:200}  
};

type MetricReliability \= {  
  isReliable: boolean;  
  reasons: ReliabilityWarning\[\];  
  minSampleNote?: string; // e.g., "Wait for ≥200 clicks for stable CVR."  
};

type MetricBlock \= {  
  metric: 'CTR'|'CVR'|'CPL'|'CPC'|'CPM'|'Leads'|'Conversions'|'Spend';  
  current: { value: number|null };  
  previous: { value: number|null };  
  delta?: number|null;  
  trend?: 'up'|'down'|'flat';  
  reliability?: MetricReliability; // NEW  
};

type ForecastBlock \= {  
  metric: string;  
  ...;  
  reliability?: MetricReliability; // NEW (e.g., short history)  
};

type ClientReportV2 \= {  
  ...;  
  globalWarnings?: ReliabilityWarning\[\]; // cross-metric events (seasonality, outages)  
};

## **4\) Rules & Thresholds**

| Check | Applies To | Rule | Warning |
| ----- | ----- | ----- | ----- |
| Low clicks | CTR/CVR/CPC | `clicks < 200` | `LOW_CLICKS` (caution): “Only {clicks} clicks — wait for ≥200 for reliable conversion data.” |
| Low conversions | CVR/CPL | `conversions < 5` | `LOW_CONVERSIONS` (caution): “Too few conversions (\<5) to estimate CVR/CPL reliably.” |
| No leads | CPL | `leads === 0` | `NO_LEADS` (critical): “Gathering data — no leads recorded yet.” (Do not compute CPL.) |
| Short window | All | `lookbackDays < 7` | `SHORT_WINDOW` (info): “Short analysis window — results may be noisy.” |
| Outlier variance | CTR/CVR | rolling σ \> 3× median(σ) or point outside 3×MAD | `OUTLIER_VARIANCE` (caution): “Unusual fluctuation — possible tracking error or external factor.” |
| Data gaps | All | missing days \> 1 in period | `DATA_GAP` (caution): “Missing {n} day(s) — trend may be distorted.” |
| External event | All | seasonality/competitor/holiday flag present | `EXTERNAL_EVENT` (info): “Performance may be affected by external events this period.” |
| Tracking suspect | All | sudden step change with UTM/source mismatch | `TRACKING_SUSPECT` (critical): “Tracking anomaly detected — verify pixel/UTM setup.” |

Thresholds are defaults; make them configurable per-client via a `reliabilityConfig`.

## **5\) Algorithm (pseudocode)**

function assessReliability(kpis, timeseries, context): MetricReliability {  
  const reasons: ReliabilityWarning\[\] \= \[\];

  if (kpis.clicks \< cfg.minClicks) reasons.push({  
    code: 'LOW\_CLICKS', level: 'caution',  
    message: \`Only ${kpis.clicks} clicks — wait for ≥${cfg.minClicks} for reliable conversion data.\`,  
    details: { clicks: kpis.clicks, minClicks: cfg.minClicks }  
  });

  if (kpis.conversions \< cfg.minConversions) reasons.push({  
    code: 'LOW\_CONVERSIONS', level: 'caution',  
    message: \`Too few conversions (\<${cfg.minConversions}) to estimate CVR/CPL reliably.\`,  
    details: { conversions: kpis.conversions }  
  });

  if (kpis.leads \=== 0\) reasons.push({  
    code: 'NO\_LEADS', level: 'critical',  
    message: 'Gathering data — no leads recorded yet.'  
  });

  if (hasMissingDays(timeseries) \> 1\) reasons.push({  
    code: 'DATA\_GAP', level: 'caution',  
    message: \`Missing ${missingDays} day(s) — trend may be distorted.\`,  
    details: { missingDays }  
  });

  if (detectOutlierVariance(timeseries.ctr) || detectOutlierVariance(timeseries.cvr)) reasons.push({  
    code: 'OUTLIER\_VARIANCE', level: 'caution',  
    message: 'Unusual fluctuation — possible tracking error or external factor.'  
  });

  if (context.externalEvents?.length) reasons.push({  
    code: 'EXTERNAL\_EVENT', level: 'info',  
    message: 'Performance may be affected by external events this period.',  
    details: { events: context.externalEvents }  
  });

  if (suspectTracking(timeseries, context)) reasons.push({  
    code: 'TRACKING\_SUSPECT', level: 'critical',  
    message: 'Tracking anomaly detected — verify pixel/UTM setup.'  
  });

  const isReliable \= reasons.length \=== 0;  
  const minSampleNote \= \!isReliable && kpis.clicks \< cfg.minClicks  
    ? \`Wait for ≥${cfg.minClicks} clicks for stable CVR.\`  
    : undefined;

  return { isReliable, reasons, minSampleNote };  
}

## **6\) Renderer Rules (Web \+ PDF)**

* **Placement:** Under each metric block and at top of Forecast section (if forecast reliability is false).  
* **Style:** Yellow/amber callout (`level=caution`), red for `critical`, blue for `info`. Use the same card style as “Info” callouts but with appropriate color accents.  
* **Behavior:**  
  * If a metric is **not reliable**, show the warning and **suppress derived KPIs** (e.g., CPL shows **“N/A — gathering data”**).  
  * Recommendations referencing unreliable metrics append “(data reliability: low)”.  
* **PDF pagination:** Warnings are rendered as bounded callouts (short accent bar inside the card); long lists paginate using the paged callout helper.

## **7\) API/Config**

`reliabilityConfig` with defaults:  
 { minClicks: 200, minConversions: 5, minWindowDays: 7 }

*   
* Client override via upload or project settings.

## **8\) QA Checklist**

* Low-clicks dataset (\<200) triggers `LOW_CLICKS` for CVR/CPC and **suppresses CPL** if leads=0.  
* Missing days in series trigger `DATA_GAP`.  
* Injected external events generate `EXTERNAL_EVENT`.  
* Outlier week with CTR spikes triggers `OUTLIER_VARIANCE`.  
* PDF shows callouts without overflow; no page-tall accent lines.

## **9\) Telemetry**

* Log each warning with `report_id`, `metric`, and `code`.  
* Track % of reports with `isReliable=false` to tune thresholds.

---

