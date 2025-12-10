# **Ad Analytics Confidence & Forecasting Upgrade — Product & Tech Spec**

**Owner:** Tyler Sparks  
 **Date:** 2025-10-10  
 **Status:** Draft (v0.1)  
 **Services:** `generate-report.ts` (Next.js API route), optional Python forecasting microservice (FastAPI)

---

## **1\) Purpose & Outcomes**

### **Problem**

Clients trust recommendations more when they understand the **methodology** and **confidence** behind them. Current reports provide metrics and an LLM narrative but lack: (1) visible formulas and data handling steps, (2) quantified confidence, (3) rigorous forecasting with intervals and backtests.

### **Goals (Success Criteria)**

1. **Confidence visibility:** Each recommendation and KPI displays a confidence score (0–100) and factor breakdown; plain-language rationale accompanies the number.  
2. **Methodology transparency:** Hover/collapsible blurbs explain CVR/CTR/CPL formulas, smoothing, outlier handling, and forecasting methods.  
3. **Better math:** Outlier control, Bayesian CVR smoothing, anomaly filtering, and quantile forecasts improve stability; backtests demonstrate accuracy.  
4. **Explainable recommendations:** Every recommendation cites the numeric evidence and forecast bands supporting it.  
5. **Governance:** Backtesting metrics (sMAPE/MAE) and interval coverage are reported. Champion/challenger selection is automatic.

### **Non-Goals**

* Replacing the LLM for narrative generation (LLM remains for explanations, not forecasting).  
* Multi-touch attribution modeling or MMM.

---

## **2\) Current System (Summary)**

* Accepts CSV → parses → computes weekly aggregates and derived KPIs (CTR, CVR, CPL, CPC, CPM).  
* Rule-based checks for anomalies and spend change.  
* Optional forecasting service (basic).  
* Sends *aggregated summary* (not raw rows) to LLM; returns structured JSON narrative.  
* Response/cost caching via in-memory and `cacheManager`.

---

## **3\) Proposed Architecture**

### **3.1 High-Level Flow**

1. **Ingest:** CSV → daily rows normalized (date, spend, imps, clicks, leads, conv).  
2. **Preprocess:** Outlier winsorization (e.g., 1–2%), STL-IQR anomaly flagging, change-point detection.  
3. **Aggregate:** 7d/14d/28d rollups; compute KPIs with Bayesian smoothing for CVR.  
4. **Forecast:** Tiered models (ETS → SARIMAX → GBM) with quantile outputs and backtesting.  
5. **Confidence Engine:** Blend of factor scores (volume, stability, recency, anomalies, backtest quality, forecast agreement).  
6. **Explainability Layer:** Human-readable methodology \+ JSON trace.  
7. **Narrative:** LLM receives summary of metrics, confidence factors, and forecast quantiles to generate explanations.  
8. **Deliver:** JSON report \+ UI components (charts, tooltips, “Why” panels).

### **3.2 Optional Python Microservice**

* **FastAPI** `/forecast` and `/backtest` endpoints.  
* Libraries: `statsmodels` (ETS/SARIMAX), `numpy/pandas`, `ruptures` (change points), `holidays`, `xgboost` or `lightgbm` (advanced tier).  
* Deployed as a separate container with a simple token auth; cached per dataset hash \+ model spec.

---

## **4\) Data Contracts**

### **4.1 Normalized Daily Input**

{  
  "date": "2025-09-28",  
  "spend": 123.45,  
  "impressions": 12000,  
  "clicks": 345,  
  "leads": 24,  
  "conversions": 18,  
  "flags": {"promo": false, "campaign\_paused": false}  
}

### **4.2 Preprocessing Output (per day)**

{  
  "date": "2025-09-28",  
  "metrics": {"spend": 120.1, "impressions": 12000, "clicks": 345, "leads": 24, "conversions": 18},  
  "winsorized": true,  
  "anomaly": {"is\_anomaly": false, "score": 0.0},  
  "regime": {"id": 3, "change\_point": false}  
}

### **4.3 Aggregated KPIs (by window)**

{  
  "window": "7d",  
  "kpis": {  
    "ctr": {"value": 0.032, "num": 345, "den": 10800},  
    "cvr": {"value": 0.069, "num": 18, "den": 260, "smoothing": {"alpha": 1, "beta": 20}},  
    "cpl": {"value": 5.12, "num": 615.0, "den": 120},  
    "cpc": {"value": 1.78},  
    "cpm": {"value": 57.0}  
  },  
  "change\_vs\_prev": {"spend": 0.12, "leads": 0.18, "ctr": 0.04, "cvr": \-0.07}  
}

### **4.4 Forecast Response (per metric)**

{  
  "metric": "leads",  
  "horizon\_days": 28,  
  "dates": \["2025-10-01", "2025-10-02"\],  
  "quantiles": {"p10": \[20, 19\], "p50": \[25, 24\], "p90": \[31, 30\]},  
  "change\_points": \[{"date": "2025-09-15", "metric": "leads"}\],  
  "anomalies": \[{"date": "2025-09-07", "score": 3.1}\],  
  "backtest": {"sMAPE": 0.14, "mae": 3.2, "p90\_coverage": 0.88}  
}

### **4.5 Confidence Trace (per recommendation)**

{  
  "recommendation": "Increase Campaign A budget by 15%",  
  "confidence": 0.87,  
  "factors": {  
    "volume": 0.30,             
    "stability": 0.22,  
    "recency": 0.12,  
    "anomalies": \-0.05,  
    "forecast\_agreement": 0.18,  
    "backtest\_quality": 0.10  
  },  
  "evidence": {  
    "streak": "3 consecutive weeks of \+18% leads",  
    "interval": "P50 aligns with actuals; 90% band coverage=0.9",  
    "cvr": "Stable within ±5%"  
  }  
}

---

## **5\) Algorithms & Methods**

### **5.1 Outlier Handling (Winsorization)**

* For each metric (spend, clicks, leads, conversions), compute p1/p99 (or p2/p98) and cap values to those thresholds.  
* Parameterize thresholds via env/config.

### **5.2 Anomaly Detection (STL \+ IQR/MAD)**

* Decompose daily series with STL (trend/seasonal/residual).  
* Flag anomalies where |residual| \> k×MAD (k≈3).  
* Exclude or downweight anomalies in aggregates and model training.

### **5.3 Change-Point Detection**

* Use PELT (ruptures) or BOCPD on spend, leads, and CVR. Reset regime features and model windows near change points.

### **5.4 Bayesian CVR Smoothing**

* CVR \= (conversions \+ α) / (clicks \+ α \+ β). Defaults: α=1, β=20 (configurable).  
* Display both raw and smoothed CVR; use smoothed for comparisons when clicks \< N (e.g., N=100).

### **5.5 Forecasting Tiers**

* **Tier 1 (Default):** ETS (additive damped trend).  
* **Tier 2:** SARIMAX with exogenous regressors (impressions, clicks, DOW, holidays).  
* **Tier 3:** Gradient-Boosted Trees with lag features (1/7/14/28-day lags, rolling means/stds), quantile loss for p10/p50/p90.  
* Select best tier via rolling-origin backtest; promote challenger if sMAPE improvement ≥ X% and interval coverage within ±5% of target.

### **5.6 Confidence Engine (0–100)**

score \= 100 \* ( 0.30\*volume \+ 0.25\*stability \+ 0.15\*recency  
               \- 0.10\*anomaly\_penalty \+ 0.10\*backtest\_quality  
               \+ 0.10\*forecast\_agreement )

* **volume:** min(1, conversions/target\_min) using windowed totals.  
* **stability:** 1 \- normalized volatility (rolling std / mean).  
* **recency:** ratio of last-7d trend consistency vs last-28d.  
* **anomaly\_penalty:** scaled count/impact of anomalies.  
* **backtest\_quality:** 1 \- normalized sMAPE (clipped).  
* **forecast\_agreement:** overlap between actuals and forecast P50; interval hit-rate.

### **5.7 Recommendation Confidence**

* Inherit base metric confidence; add adjustments based on uplift evidence (e.g., 3-week streaks, significant positive deltas) and risk (budget volatility, regime switches).

---

## **6\) API & Contract Changes (TypeScript)**

### **6.1 New Interfaces**

export type MethodologyNote \= {  
  metric: "CTR"|"CVR"|"CPL"|"CPC"|"CPM"|"Forecast";  
  formula: string;            // e.g., "conversions / clicks"  
  adjustments?: string\[\];     // e.g., \["Winsorized 1-99%", "Bayesian α=1, β=20"\]  
  why\_it\_matters: string;     // client-friendly blurb  
};

export type ConfidenceFactors \= {  
  volume: number; stability: number; recency: number; anomalies: number;  
  backtest\_quality?: number; forecast\_agreement?: number;  
};

export type ConfidenceExplanation \= {  
  score: number;              // 0–100  
  level: "Low"|"Moderate"|"High";  
  factors: ConfidenceFactors;  
  evidence: Record\<string,string|number|boolean\>;  
};

export type ForecastBlock \= {  
  metric: "spend"|"leads"|"conversions";  
  horizon\_days: number;  
  quantiles: { p10: number\[\]; p50: number\[\]; p90: number\[\] };  
  dates: string\[\];  
  change\_points: { date: string; metric: string }\[\];  
  anomalies: { date: string; score: number }\[\];  
  backtest: { sMAPE: number; mae: number; p90\_coverage: number };  
};

export type RecommendationWithConfidence \= {  
  title: string;  
  actions: string\[\];  
  success\_metric: string;  
  confidence: ConfidenceExplanation;  
};

### **6.2 Report Additions**

export type ClientReport \= {  
  // existing fields …  
  methodology: MethodologyNote\[\];                   // NEW  
  confidence: Record\<string, ConfidenceExplanation\>; // per KPI and overall  
  forecasts?: ForecastBlock\[\];                      // quantile forecasts per metric  
  recommendations: RecommendationWithConfidence\[\];  // enriched with confidence  
  audit?: { confidence\_trace: any; preprocessing: any; model\_choice: any };  
};

### **6.3 LLM Prompt Update (Summary)**

* Include: KPI deltas, **confidence per KPI**, **forecast quantiles (p10/p50/p90)**, and **why-factors**.  
* Instruction: “Explain **how** each confidence level is derived and tie recommendations to numeric evidence and forecast ranges; output valid JSON only.”

---

## **7\) UI/UX Requirements**

1. **Methodology Tooltips/Drawers:** For each KPI and Forecast; show formula \+ adjustments \+ why-it-matters.  
2. **Confidence Badge:** Color-coded (Low/Moderate/High) with a clickable panel revealing factor breakdown and evidence bullets.  
3. **Trend Charts:** Daily series with rolling average; anomaly markers; shaded forecast bands (p10–p90).  
4. **Why This Recommendation:** Inline box under each recommendation: “Because …” with bullets citing trends, backtest quality, and forecast alignment.  
5. **Audit Tab (Analyst-Only):** Raw confidence\_trace JSON and backtest metrics.

---

## **8\) Telemetry & Monitoring**

* Log preprocessing stats (winsorization rate, anomaly counts).  
* Record model selection, backtest metrics, and interval coverage.  
* Emit confidence scores and recommendation acceptance outcomes (if tracked) for offline calibration.

---

## **9\) Security & Privacy**

* Never send raw row-level data to the LLM.  
* Strip PII fields on ingress; keep only numeric series and calendar features.  
* Sign and cache model responses keyed by dataset hash \+ spec; encrypt at rest if stored.

---

## **10\) Rollout Plan**

1. **Phase 1 (Calc & UI):** Winsorization, Bayesian CVR, methodology tooltips, confidence engine v1 (volume/stability/recency/anomalies), ETS forecasts with intervals.  
2. **Phase 2 (Forecasting+):** Add SARIMAX \+ backtesting; integrate forecast\_agreement and backtest\_quality into confidence.  
3. **Phase 3 (Advanced):** GBM quantile model; change-point features; champion/challenger.

---

## **11\) QA & Acceptance Criteria**

* **Math:** Smoothing only affects low-volume cases; unit tests for CVR smoothing and winsorization.  
* **Forecasts:** Backtest sMAPE ≤ baseline by ≥10%; 90% interval coverage between 0.85–0.95.  
* **Confidence:** Factor totals produce score ∈ \[0,100\]; classification thresholds: High ≥80, Moderate ≥50.  
* **UX:** Tooltips render; confidence panel shows numeric factors; charts show anomalies and forecast bands.  
* **LLM:** Output validates against schema; explanations reference numeric evidence.

---

## **12\) Risks & Mitigations**

* **Overconfidence:** Calibrate by linking confidence to coverage and backtest metrics.  
* **Client confusion:** Keep methodology collapsible; default to plain language.  
* **Model drift:** Monitor coverage breach alerts; retrain/reselect models automatically.

---

## **13\) Open Questions**

* What default priors (α, β) should we choose per channel/vertical?  
* Do we segment forecasts by campaign or aggregate account-level only?  
* SLA for microservice latency? (Target p95 \< 600ms ETS, \< 1.5s SARIMAX)

---

## **14\) Example Methodology Notes (Ready to Ship)**

\[  
  {"metric":"CVR","formula":"conversions / clicks","adjustments":\["Bayesian smoothing α=1, β=20","Winsorized 1–99%"\],"why\_it\_matters":"Shows landing page and offer efficiency; stabilizes when samples are small."},  
  {"metric":"CTR","formula":"clicks / impressions","adjustments":\["Winsorized 1–99%"\],"why\_it\_matters":"Measures ad engagement; proxy for creative/targeting strength."},  
  {"metric":"CPL","formula":"spend / leads","adjustments":\["Anomaly exclusion via STL+MAD"\],"why\_it\_matters":"Cost to acquire a lead; primary efficiency lever."},  
  {"metric":"Forecast","formula":"Quantile forecast (p10/p50/p90)","adjustments":\["ETS additive trend","Backtest sMAPE reported","Interval coverage monitored"\],"why\_it\_matters":"Plans budgets under uncertainty; shows upside/downside bands."}  
\]

---

## **15\) Pseudo-Code Inserts**

### **15.1 Confidence Engine (TS)**

function classify(score:number){  
  if(score\>=80) return "High"; if(score\>=50) return "Moderate"; return "Low";  
}

export function computeConfidence(f:{  
  conversions:number, clicks:number, targetMinConv:number,  
  vol:number, recency:number, anomalyPenalty:number,  
  sMAPE?:number, coverage?:number, p50Agreement?:number  
}){  
  const volume \= Math.min(1, f.conversions / (f.targetMinConv||100));  
  const stability \= 1 \- Math.min(1, f.vol); // normalized std/mean  
  const recency \= Math.max(0, Math.min(1, f.recency));  
  const anomalies \= Math.min(1, f.anomalyPenalty);  
  const backtestQuality \= f.sMAPE\!=null ? Math.max(0, 1 \- Math.min(1, f.sMAPE)) : 0.5;  
  const forecastAgreement \= f.p50Agreement\!=null ? f.p50Agreement : 0.5;

  const score \= 100 \* (0.30\*volume \+ 0.25\*stability \+ 0.15\*recency \- 0.10\*anomalies \+ 0.10\*backtestQuality \+ 0.10\*forecastAgreement);  
  return { score, level: classify(score) };  
}

### **15.2 Bayesian CVR**

export function smoothedCVR(conversions:number, clicks:number, alpha=1, beta=20){  
  return (conversions \+ alpha) / (clicks \+ alpha \+ beta);  
}

### **15.3 LLM Prompt (Excerpt)**

{  
  "instruction": "Explain confidence levels and tie each recommendation to numeric evidence and forecast bands. Output valid JSON only.",  
  "inputs": {  
    "kpi\_deltas": {"spend":0.12, "leads":0.18, "cvr":-0.07, "ctr":0.04},  
    "confidence": {"CVR": {"score":82, "factors": {"volume":0.8, "stability":0.7, "recency":0.6, "anomalies":0.0}}},  
    "forecasts": {"leads": {"p10": \[20,19\], "p50": \[25,24\], "p90":\[31,30\]}}  
  }  
}

---

**End of Spec**

Done\! I drafted a full “Ad Analytics Confidence & Forecasting Upgrade — Product & Tech Spec” with architecture, algorithms, data contracts, TS interfaces, UX, QA/acceptance, rollout, and example snippets. Want me to tailor any parts (e.g., your exact UI framework, the Python stack, or your current CSV schema) before you share it with your marketing partner?

