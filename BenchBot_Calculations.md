frontend/api/[generate-report.ts](http://generate-report.ts) breakdown

Absolutely—here’s a clear breakdown of what the uploaded API route (`generate-report.ts`) does, split into:

* what it computes locally (on its own),  
* what it sends to the LLM API,  
* and how it uses the LLM response.

---

# **What it does locally (no LLM)**

1. **Validates environment and (optionally) API access**  
* Verifies `OPENAI_API_KEY` shape on module load.  
* Has an optional `x-api-key` header check (currently commented out).  
* Logs helpful diagnostics on errors.  
2. **Accepts a POST with a CSV file**  
* Uses `formidable` to handle a multipart upload.  
* Expected form fields: `client_name`, `analyst_notes` (optional), `enable_forecasting` (boolean as string), `industry` (e.g., `"b2b_saas"`).  
3. **Parses and validates the CSV**  
* Uses `Papa.parse({ header: true })`.  
* Sorts rows by `Date` and filters out rows missing `Date` or `Spend`.  
* Requires at least two weeks of data: defines:  
  * **currentWeek**: rows where `Date` \> latestDate − 7 days  
  * **previousWeek**: rows where `Date` is in (latestDate − 14 days, latestDate − 7 days\]  
4. **Aggregates KPIs (week-over-week)**  
* Sums for each week: `Spend`, `Impressions`, `Clicks`, `Leads`, `Conversions`.  
* Derives metrics for both weeks:  
  * `CTR = Clicks / Impressions`  
  * `CVR = Conversions / Clicks`  
  * `CPL = Spend / Leads`  
  * `CPA = Spend / Conversions`  
  * `CPC = Spend / Clicks`  
  * `CPM = Spend / (Impressions/1000)`  
* Builds a **high-level metrics** array with:  
  * current, previous, % change (or `null` if div-by-zero),  
  * confidence flags (e.g., low sample sizes for conversions),  
  * trend direction (up/down/flat),  
  * human-readable metric definitions.  
5. **Spend-change reasoning (rule-based)**  
* Generates likely causes for large spend drops/increases (paused campaigns, billing issues, scaling, etc.) based on thresholds.  
6. **Anomaly & data-quality warnings (rule-based)**  
* Examples:  
  * Low sample sizes (e.g., conversions \< 20).  
  * Mismatched CTR↑ with CVR↓ (possible landing page disconnect).  
  * Large spend drops.  
  * Possible tracking issues (clicks \> 0 but conversions \= 0).  
7. **Forecasting (if enabled)**  
* Instantiates `ForecastingService` and calls `generateForecast(sortedData, industry)` to produce trend projections, industry benchmarks, danger zones, growth opportunities, etc. (This is all local code from `../../lib/forecasting`—no LLM.)  
8. **Caching**  
* Two layers:  
  * **Local in-memory cache** (5-minute TTL) for the entire API response, keyed by SHA-256 of file content \+ `client_name` \+ `analyst_notes`.  
  * **AI insights cache** via an imported `cacheManager` (TTL \~30 minutes) keyed by a similar hash, so repeat calls with identical inputs avoid re-hitting OpenAI.  
  * Limits cache size (evicts oldest) and runs periodic cleanup.  
9. **Response assembly**  
* Returns a structured **ClientReport** JSON including:  
  * client name, period label, week date bounds, timezone, data freshness,  
  * high-level metrics, spend-change analysis, data warnings,  
  * analyst notes (if provided),  
  * optional forecasting payload and summary,  
  * AI-generated insights (see below),  
  * a human-friendly “interpretation” string formatted from AI output.

---

# **What it sends to the LLM API**

It **does not send your raw CSV** or row-level data.  
 It sends only a compact prompt containing:

* **Client name** (`clientName`).  
* **Aggregated, week-over-week metrics** computed locally:  
  * Current and previous values of: `Spend`, `Leads`, `CTR`, `CVR`, `CPL`, `CPC`, `CPM`.  
  * Inline % deltas for Spend and Leads.

A strict instruction to return **valid JSON** with this shape:  
 {  
  "executive\_summary": {  
    "what\_happened": \[ "...", "..." \],  
    "efficiency": "…",  
    "interpretation": "…"  
  },  
  "recommendations": \[  
    {"horizon": "immediate" | "short\_term" | "mid\_term", "title": "…", "actions": \["…"\], "success\_metric": "…"},  
    ...  
  \],  
  "monitoring\_plan": {  
    "metrics": \["Spend", "CPL", "CTR", "CVR"\],  
    "alerts": \["CPL rises \>20%", "CVR drops \>25%"\]  
  }  
}

*   
* **System message**: “You output only valid JSON.”  
* **Model**: `gpt-4o-mini` with `response_format: { type: "json_object" }` and `temperature: 0.2`.

**Not sent:** raw rows, dates per row, analyst notes, forecasting data, or any other file contents.

---

# **How the LLM response is used**

* The code parses the JSON from OpenAI and injects into the final report as:  
  * `executive_summary`  
  * `recommendations`  
  * `monitoring_plan`  
* It also formats the executive summary into a readable **interpretation** string for the report.  
* The LLM output is cached (via `cacheManager`) to avoid repeated cost.

---

# **Quick mental model (data flow)**

1. Upload CSV → parse → validate → split into 2 weeks → aggregate KPIs → derive % changes.  
2. Run local rule-based analysis (warnings, spend reasons).  
3. (Optional) Run local forecasting service.  
4. Build **LLM prompt** with only week-over-week KPI summaries → call OpenAI.  
5. Merge LLM JSON into final **ClientReport** → cache → return.

---

If you want, I can also scan for potential PII leakage patterns or add redaction hooks before building the LLM prompt—just say the word and I’ll bake that into a short checklist for you.

—---------------

Absolutely—there’s a lot you can do to upgrade both the math and the forecasting without turning the whole thing into an ML research project. Here’s a pragmatic, layered plan that fits your current flow (CSV → weekly aggregates → rule-based insights → optional forecasting → LLM summary).

# **1\) Tighten the core calculations**

* **Robust KPIs:** Use winsorization on outliers (e.g., cap top/bottom 1–2%) before computing CTR/CVR/CPC/CPA so single-day spikes don’t skew a 7-day window.  
* **Better denominators:** Where Clicks/Leads are small, compute **Wilson intervals** and surface uncertainty with error bars. Prefer **rate smoothing**:  
   `smoothed_CVR = (conversions + α) / (clicks + α + β)` with Beta priors (e.g., α=1, β=20).  
* **Attribution sanity checks:** Add quick heuristics for tracking breaks (Clicks \>\> Sessions, Conversions=0); downweight such days in aggregates.

# **2\) Professionalize forecasting (good → great)**

## **Good (low lift, big win)**

* **Exponential Smoothing (ETS):** Level \+ trend with damping for short weekly series. Forecast point \+ 80/95% intervals.  
* **STL decomposition on daily data, re-aggregate weekly:** Separates trend/seasonality; improves stability if you have \>8–12 weeks of data.  
* **Quantile forecasts:** Return P10/P50/P90 (not just a single point) to drive risk-aware decisions.

## **Better (classic time series)**

* **SARIMAX (dynamic regression):**  
   Targets: Spend, Leads, Conversions.  
   Regressors: Impressions, Clicks, CTR, CVR, day-of-week, holidays, campaign toggles.  
   Benefits: handles autocorrelation, seasonality, and “explainable” drivers.  
* **TBATS/Theta** for strong multiple seasonality (e.g., daily \+ weekly patterns).

## **Best (modern \+ isomorphic with your pipeline)**

* **Gradient-boosted trees for tabular time series** (LightGBM/XGBoost/CatBoost) with lagged features:  
  * Lags: y(t−1..t−28), rolling means/stds (7/14/28-day), rolling CTR/CVR, 7-day deltas.  
  * Covariates: budget flags, channel/campaign dummies, holidays, price changes, promo flags.  
  * Train per-metric (Spend, Leads, Conversions) and output quantiles.  
* **Probabilistic forecasts** via quantile loss or NGBoost for calibrated intervals.

# **3\) Detect changes and anomalies (before forecasting)**

* **Change-point detection:** Bayesian Online Change Point Detection or “Ruptures” (PELT) on Spend/Leads/CVR. When detected, reset model or add regime feature.  
* **Anomaly detection:** STL residual \+ IQR / MAD rule; flag and downweight anomalies in model training windows.

# **4\) Causal & scenario intelligence (great for marketers)**

* **Causal Impact / Synthetic Controls:** When Spend changed (or a campaign launched), estimate effect on Leads/CVR vs a counterfactual. Returns uplift with confidence.  
* **What-if scenarios (deterministic \+ stochastic):**  
  * Deterministic: “If Spend \+10% with current CPC/CVR, expect Leads …”  
  * Stochastic: Sample from forecast distribution; report probability of hitting target CPL.

# **5\) Backtesting & model governance (trustworthy outputs)**

* **Rolling-origin cross-validation:** Walk-forward splits (e.g., train 8 weeks → test 1 week, slide).  
* **Metrics:** MAPE (guard against zero with sMAPE), MAE, interval coverage (e.g., 90% intervals should cover ≈90% of outcomes).  
* **Champion/challenger:** Keep ETS as fallback; promote SARIMAX/GBM only if it beats baseline by X% on sMAPE and coverage.

# **6\) Integration pattern that won’t fight your TS API**

* **Keep Node/TS route; call a small Python micro-service** (FastAPI) for modeling. Python gives you: `statsmodels` (ETS, SARIMAX), `prophet` (optional), `ruptures`, `lightgbm/xgboost`, `holidays`.

**Contract:** Your TS route sends a tidy frame (date, spend, impressions, clicks, leads, conversions, flags). Python returns:  
 {  
  "metric": "spend",  
  "horizon\_days": 28,  
  "quantiles": {"p10":\[...\], "p50":\[...\], "p90":\[...\]},  
  "change\_points":\[{"date":"2025-09-12","metric":"spend"}\],  
  "anomalies":\[{"date":"2025-09-03","z":3.2}\],  
  "backtest": {"sMAPE":0.14, "p90\_coverage":0.88}  
}

*   
* **Caching:** Key by dataset hash \+ model spec; store forecasts/by-quantile to reuse across identical uploads.

# **7\) Make the LLM work *with* the model (not instead of it)**

* **Don’t let the LLM forecast.** Give it the **quantile forecast summaries, change-points, and anomalies** and ask for:  
  * executive narrative,  
  * risk framing (P10/P90),  
  * scenario recommendations and monitoring thresholds.  
* Prompt it to align recommendations with **measurable levers** (bids, budget, geo, creative, LP speed) and **success metrics** that map to your KPIs.

# **8\) Minimal-code path you can ship first**

1. Add **winsorization \+ Beta smoothing** for CVR/CPL.  
2. Implement **ETS \+ quantile intervals** (via bootstrapped residuals) as your default.  
3. Add **STL-IQR anomaly filter** before computing weekly aggregates.  
4. Expose **forecast quantiles and coverage** in your response; have the LLM summarize them.

# **9\) Example (pseudo-interfaces)**

// TS → Python request  
type ForecastRequest \= {  
  series: Array\<{date: string, spend: number, impressions: number, clicks: number, leads: number, conversions: number, flags?: Record\<string,boolean\>}\>;  
  target: "spend" | "leads" | "conversions";  
  horizonDays: 28;  
  model: "ets" | "sarimax" | "gbm";  
  regressors?: string\[\];  // \["impressions","clicks","cvr","dow","holiday","promo"\]  
};

type ForecastResponse \= {  
  quantiles: { p10: number\[\]; p50: number\[\]; p90: number\[\] };  
  dates: string\[\];  
  changePoints: { date: string; metric: string }\[\];  
  anomalies: { date: string; score: number }\[\];  
  backtest: { sMAPE: number; mae: number; p90\_coverage: number };  
};

# **10\) Monitoring & alerts**

* Alert on **coverage breaches** (actual falls outside P10–P90), **CPL drift** (\>20%), **CVR drop** (\>25%), or **change-point** near campaign toggles.

---

If you want, I can sketch the FastAPI Python endpoint with ETS \+ SARIMAX, including walk-forward backtesting and a simple STL-IQR anomaly filter, and show exactly how to call it from your `generate-report.ts`.

—---------------------

Perfect — your partner’s instincts are spot-on. Clients will *always* trust recommendations more when they understand **why** a model (or even simple logic) is confident. You don’t need to expose formulas, but you can make the process transparent and defensible. Here’s how to enhance your current logic to provide *visible methodology* and *confidence reasoning* without overwhelming the reader.

---

## **1\. Add a “Confidence Engine” layer**

Each metric (CVR, CTR, CPL, etc.) already has current and previous values.  
 You can calculate a **Confidence Score** based on:

* **Data volume** (e.g., conversions or clicks per week).  
* **Volatility** (standard deviation of daily values).  
* **Recency consistency** (how stable the metric has been recently).  
* **Anomaly density** (how many points were filtered or flagged).

**Formula (example):**

confidence \= 0.4 \* dataVolumeScore  
           \+ 0.3 \* stabilityScore  
           \+ 0.2 \* recencyScore  
           \- 0.1 \* anomalyPenalty;

Scale this 0–100 and classify:

* 80–100 \= High Confidence (stable, ample data)  
* 50–79 \= Moderate Confidence (some variability)  
* \<50 \= Low Confidence (noisy or small sample)

Add short **explanations** next to it:

Confidence: 72 (Moderate) – based on 280 conversions and stable CTR trend.

---

## **2\. Display mini “methodology” blurbs for key KPIs**

Clients want to know how CVR or CPL are derived, in plain English:

| Metric | Description |
| ----- | ----- |
| **CVR (Conversion Rate)** | Calculated as *Conversions ÷ Clicks*. Shows how efficiently clicks turn into leads or sales. Influenced by landing page quality, offer clarity, and ad relevance. |
| **CTR (Click-Through Rate)** | *Clicks ÷ Impressions*. Measures engagement; a proxy for creative or targeting strength. |
| **CPL (Cost per Lead)** | *Spend ÷ Leads*. Indicates acquisition efficiency. A rising CPL with flat Leads may mean inefficient targeting or increased bid costs. |

You can render this as collapsible “How this is calculated” tooltips.

---

## **3\. Confidence reasoning per recommendation**

When generating recommendations (from AI or logic), store the reasoning chain:

Example:

{  
  "recommendation": "Increase budget on Campaign A by 15%",  
  "confidence": 0.83,  
  "based\_on": {  
    "trend\_consistency": "Spend up 12%, Leads up 18% for 3 consecutive weeks",  
    "forecast\_alignment": "ETS model predicts \+10–15% leads next week",  
    "no\_recent\_anomalies": true  
  },  
  "interpretation": "This suggests scaling is yielding efficient growth without cost inflation."  
}

Show this transparently to users:

**Why we’re confident:** This trend has held for 3 weeks, matches forecasted gains, and shows consistent CVR.

---

## **4\. Visualize the “confidence story”**

Add small visuals:

* **Trend graphs** (with shaded forecast intervals).  
* **Stability meters** (bar or dial from low→high).  
* **Annotation layer:** Mark anomalies or campaign changes (“Budget Increase”, “Landing Page Update”) to show why the system trusts or doubts a pattern.

---

## **5\. Tie AI reasoning to numeric evidence**

Update your LLM prompt to explicitly answer:

“Explain how you arrived at each confidence level using these metrics and trends. Reference CVR, CTR, and CPL changes explicitly.”

That ensures the AI bases confidence on numeric deltas, not language uncertainty.

---

## **6\. Optional: Confidence “audit log”**

For analysts:

* Keep a small JSON trace (`confidence_reasoning_log`) showing how each score was computed.  
* If clients challenge a recommendation, your team can back it up with data.

---

## **7\. Example UX snippet**

**Recommendation:** Pause low-converting campaign segments.  
 **Confidence:** 89% (High)  
 **Why:** CVR decreased by 34% over 2 weeks while Spend remained flat. 95% forecast interval suggests \<10% recovery probability next week.  
 *(Derived from 3,200 clicks, 220 conversions, volatility ±4%)*

---

If you’d like, I can help you **add a “confidence reasoning module”** to your TypeScript backend — a plug-in that automatically assigns confidence levels and human-readable explanations for each metric and forecast.

Would you like me to outline how that module would integrate with your current `generate-report.ts` flow?

—-----

Yes — 100%. The **calculation improvements** we discussed earlier can do *double duty*: they not only make the analytics more accurate, but they also give you *visible, explainable building blocks* for user confidence. Think of it as *translating math into trust signals*. Here’s how you can leverage each improvement to both **enhance accuracy** and **show your work** in a way that builds client confidence.

---

## **🧠 1\. From Calculations → Transparency Features**

| Improvement | What it adds technically | How to *show* it for confidence |
| ----- | ----- | ----- |
| **Outlier Winsorization** | Caps extreme highs/lows in daily metrics to prevent distortion. | “Removed top 1% spend spikes to ensure stable averages. This reduces noise from short-term anomalies.” |
| **Smoothed Conversion Rate (Bayesian CVR)** | Avoids misleading 0% or 100% CVRs when volumes are small by adding pseudo-conversions. | “CVR smoothed using Bayesian prior: `CVR = (conversions + 1) / (clicks + 21)`. This gives more realistic values with small samples.” |
| **Rolling Averages & Standard Deviations** | Tracks trends using the past 7/14/28-day moving averages. | “Rolling average shows sustained performance beyond one-off surges.” *(Visual: shaded rolling trend vs. raw daily line.)* |
| **Confidence Interval or Error Band** | Adds an uncertainty range (e.g., 95% interval). | “Predicted CVR \= 3.4% ± 0.5%. Most results fall within this band, meaning 85–95% reliability.” |
| **Change-Point Detection** | Detects statistically significant shifts in behavior. | “Detected a major trend change on Sep 15 — likely due to new creative launch.” |
| **Anomaly Detection (IQR/MAD)** | Flags outliers for review or exclusion. | “1 day flagged as anomaly (Spend doubled). Excluded from confidence score.” |
| **ETS or SARIMAX Forecasts** | Generates trend-aware, statistically backed predictions. | “Forecast uses 12 weeks of spend and conversion data with 90% confidence interval.” |
| **Quantile Forecasting** | Returns optimistic, median, and conservative predictions. | “We expect 120–150 leads next week (80% range). Current trend favors the upper quartile.” |

Each of these can be summarized in plain English alongside the charts or metrics — clients love *“We’ve accounted for…”* statements.

---

## **🔍 2\. Turn Your Math into “Confidence Factors”**

You can make confidence feel tangible by showing which factors are driving the score. Example:

**Confidence Level:** 84% (High)  
 **Factors:**  
 ✅ 12 weeks of stable data (+0.3)  
 ✅ Consistent upward trend (+0.25)  
 ⚠️ 2 small anomalies (−0.1)  
 ✅ Forecast matches trend (+0.2)  
 ✅ Large sample size (+0.15)

Internally, this can be computed as a weighted blend of numeric scores (0–1) per factor.  
 Externally, you display both the total and the factor breakdown for transparency.

---

## **📈 3\. Add “Methodology Snapshots” Beside Each Metric**

Instead of burying math in documentation, include expandable or hoverable snippets like:

**CVR (Conversion Rate)**  
 *Formula:* `Conversions ÷ Clicks`  
 *Method:* Bayesian smoothing applied for small samples (α \= 1, β \= 20).  
 *Why it matters:* Indicates landing page or targeting effectiveness.

**Forecast Range (Spend)**  
 *Model:* Exponential Smoothing with 14-day seasonality.  
 *Confidence:* 90% of historical data falls within forecast band.  
 *Interpretation:* Budget changes are predicted to impact Leads by ±12%.

This bridges the gap between “magic number” and “measured number.”

---

## **🧩 4\. Tie Confidence Directly to the Recommendation**

Right now your recommendations (LLM or rule-based) are static sentences.  
 You can enhance them with *quantified backing*:

**Recommendation:** Increase top-performing campaign budget by 10%.  
 **Confidence:** 87% (High)  
 **Why:** Trend has shown \+22% conversion growth for 3 weeks with a 95% forecast match.  
 *Data-backed factors:* Consistent CVR, strong CTR stability, no anomalies detected.

That makes it clear the system’s “opinion” is grounded in measured consistency.

---

## **🧮 5\. A Lightweight “Explainability Layer” (Implementation Idea)**

Add a JSON object to your report like this:

"confidence\_explanation": {  
  "cvr": {  
    "formula": "conversions / clicks",  
    "adjustments": {  
      "smoothing": "Bayesian prior α=1, β=20",  
      "outlier\_filter": "99th percentile winsorized"  
    },  
    "data\_volume": 230,  
    "volatility": 0.06,  
    "final\_confidence": 0.82  
  },  
  "forecast": {  
    "model": "ETS additive trend",  
    "training\_weeks": 12,  
    "forecast\_interval": "90%",  
    "backtest\_error": 0.12  
  }  
}

Then, in your frontend, translate that into friendly text:

“We used 12 weeks of data and an exponential trend model. The model has a 12% average backtest error. Your results are within expected confidence bounds.”

---

## **🧩 6\. Integrate with AI narrative (final step)**

Once you compute all of this, you can feed a *summary of the methodology* into your LLM prompt:

“Here are the statistical confidence scores and formulas behind each metric. Include them in your explanation to show how these recommendations were derived.”

The LLM can then generate human-readable phrasing like:

“Because your click-through rate improved steadily for 3 weeks and conversion rate stabilized within ±5%, we’re 85% confident that increasing spend will yield similar returns.”

---

## **✅ 7\. Result: Mathematical Honesty \= Trust**

By showing:

* **How** each number was derived,  
* **How confident** the system is, and  
* **Why** that confidence exists,

you turn opaque analytics into a transparent methodology your clients can *believe in* — even if they don’t fully understand the math.

---

If you’d like, I can mock up an example **“Confidence & Methodology” report block** (JSON \+ human-readable version) that plugs right into your current report output, using your existing CVR/CPL logic.  
 Would you like me to generate that next?

—---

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

