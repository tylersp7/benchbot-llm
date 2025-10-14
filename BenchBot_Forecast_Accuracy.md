I also included a few smart enhancements (calibration, pinball loss, and guardrails) 

---

# **BenchBot — Forecast Accuracy Tracking & Auto-Confidence (Spec \#2)**

## **1\) Goal**

Continuously measure how well BenchBot’s forecasts match reality, show that to users, and **automatically adjust confidence** in current recommendations/forecasts based on recent accuracy. Integrates with Spec \#1 (Reliability Warnings).

---

## **2\) Scope**

* Metrics: **Leads, Conversions, Spend, CPL, CVR** (others optional).  
* Horizons: **7-day**, **14-day**, **28-day** (configurable).  
* Tracks accuracy for:  
  * **Point forecasts** (P50/median).  
  * **Intervals** (P10–P90 coverage).  
* Updates confidence **weekly** (or per new report).

---

## **3\) Data Model Changes**

### **3.1 Historical store (lightweight DB table or JSON file)**

type AccuracySample \= {  
  id: string;                  // \`${clientSlug}\_${metric}\_${issuedAt}\_${horizon}\`  
  clientSlug: string;  
  metric: 'leads'|'conversions'|'spend'|'cpl'|'cvr';  
  horizonDays: 7|14|28;  
  issuedAt: string;            // ISO when forecast was generated  
  targetStart: string;         // first date of the forecast window  
  targetEnd: string;           // last date of the forecast window  
  forecastP50: number\[\];       // length \= horizonDays (daily)  
  forecastP10?: number\[\];      // optional if bands exist  
  forecastP90?: number\[\];  
  actual: number\[\];            // realized daily values for the same dates (filled later)  
  status: 'pending'|'complete'|'partial';  
  // Derived accuracy metrics (filled when complete)  
  mape?: number;               // Mean Abs % Error vs P50  
  smape?: number;              // Symmetric MAPE  
  pinballLossP10?: number;     // average quantile loss for p10  
  pinballLossP50?: number;     // average quantile loss for p50 (MAE equiv.)  
  pinballLossP90?: number;  
  intervalCoverage?: number;   // fraction of days actual within \[P10,P90\]  
};

### **3.2 Report DTO extension (ClientReportV2)**

type ForecastAccuracySummary \= {  
  metric: AccuracySample\['metric'\];  
  horizonDays: AccuracySample\['horizonDays'\];  
  window: '4w'|'8w'|'12w';        // rolling window used  
  mapeAvg: number;                // avg over window  
  smapeAvg: number;  
  intervalCoverageAvg?: number;   // avg coverage over window  
  expectedCoverage?: number;      // e.g., 0.80 for P10–P90  
  calibrationNote?: string;       // "Bands too narrow" / "Slightly wide"  
};

type ClientReportV2 \= {  
  ...  
  accuracy?: ForecastAccuracySummary\[\];   // per metric x horizon  
  confidenceCal?: {  
    metric: AccuracySample\['metric'\];  
    baseScore: number;                    // from existing logic  
    adjustedScore: number;                // after accuracy-based adjustment  
    factors: Record\<string, number\>;      // e.g., {recent\_mape: 0.82, coverage: 0.9}  
    note?: string;                        // human-readable explanation  
  }\[\];  
};

---

## **4\) Pipeline**

### **4.1 On forecast creation (current flow)**

When you generate a forecast in a report:

1. Persist a new `AccuracySample` with `status:'pending'`, storing P50/P10/P90 arrays and the expected dates.

### **4.2 On subsequent runs (T+7/T+14/T+28)**

1. Fetch the **actuals** for those dates.  
2. Fill `actual[]`. If any dates missing, mark `status:'partial'` (compute metrics on available days; still useful).  
3. Compute error metrics (see §5).  
4. Save the sample as `complete` (or keep `partial` if gaps remain).

### **4.3 Weekly aggregation**

For each `(metric, horizon)` pair:

* Collect the **last N complete** samples in a rolling window (default N ≈ 4–8).  
* Aggregate MAPE, sMAPE, interval coverage → produce `ForecastAccuracySummary` for the next report.

---

## **5\) Metrics & Formulas**

### **5.1 Point accuracy (P50)**

* **MAPE**:

  \\text{MAPE}=\\frac{1}{n}\\sum \\left|\\frac{A\_t \- F\_t}{A\_t \+ \\epsilon}\\right|

* **sMAPE** (more stable near zero):

  \\text{sMAPE} \= \\frac{1}{n}\\sum\\frac{|A\_t-F\_t|}{(|A\_t|+|F\_t|)/2 \+ \\epsilon}

### **5.2 Quantile quality (P10/P90 bands)**

* **Pinball loss** for quantile (0.1/0.5/0.9):

  L\_q(A,F) \= \\max\\left(q\\cdot(A-F),(q-1)\\cdot(A-F)\\right)

* **Interval coverage**: fraction of days where .  
   Target ≈ **0.80** (80% band).  
  * If coverage ≪ target → bands **too narrow** (under-dispersed).  
  * If coverage ≫ target → bands **too wide** (over-dispersed).

---

## **6\) Auto-Confidence Adjustment**

### **6.1 Base → Adjusted score**

Let `baseScore ∈ [0,100]` be your existing confidence. Compute a **penalty** from recent error:

// Inputs from the last 4 completed samples (or fewer if early days)  
const mape \= clamp(avg(last4.map(s \=\> s.mape)), 0, 1); // 0..1  
const cov  \= avg(last4.map(s \=\> s.intervalCoverage ?? NaN)); // 0..1  
const targetCov \= 0.80;

// Error-based penalty (nonlinear; steeper after 20% MAPE)  
const penMAPE \= Math.min(1, Math.pow(mape / 0.20, 1.25)); // \>1 capped

// Coverage penalty (too narrow hurts more than too wide)  
const covGap \= (cov ?? targetCov) \- targetCov;  
const penCov \= cov \== null ? 0 : (covGap \< 0 ? Math.min(0.25, Math.abs(covGap)\*0.8) : Math.max(-0.10, \-covGap\*0.5));   
// narrow \=\> \+penalty up to \+0.25; wide \=\> small negative penalty (bonus)

const penalty \= clamp( (0.7 \* penMAPE) \+ (0.3 \* Math.max(0, penCov)), 0, 1);  
const adjustedScore \= Math.round( baseScore \* (1 \- 0.6\*penalty) ); // max 60% down-weight  
const adjustedLevel \= adjustedScore \>= 80 ? 'High' : adjustedScore \>= 60 ? 'Moderate' : 'Low';

**Notes**

* Map **recent MAPE** more heavily than coverage.  
* Cap the down-weight so confidence can’t drop to zero from one bad week.  
* If **Reliability Warnings** (`isReliable=false`) for the same metric/period, apply an extra **soft cap** (e.g., `adjustedScore = Math.min(adjustedScore, 60)`).

### **6.2 Calibration note (user-visible)**

* If coverage \< 0.65 → “Intervals were too narrow in recent weeks (actuals fell outside bands more often than expected); confidence reduced.”  
* If coverage 0.85–0.95 → “Forecast intervals slightly conservative; point accuracy remains the primary driver.”

---

## **7\) Rendering (Web \+ PDF)**

### **7.1 In Forecast section header**

* **“Forecast accuracy (last 4)”** chip with:  
  * P50 sMAPE: e.g., **12%**  
  * Coverage: e.g., **0.82 / 0.80 target**  
* Tooltip or footnote: brief explanation of metrics.

### **7.2 Confidence badge on Recommendations/Forecasts**

* Show **Adjusted Confidence** (score \+ level) and a mini “why” popover:  
  * “Adjusted from 86 → 74 due to recent error (MAPE 22% \> 20% threshold).”  
  * If Reliability flagged: “Data reliability low; confidence capped.”

### **7.3 Small “Accuracy over time” sparkline (optional)**

* 8–12 points of sMAPE; target band line at 20%.

### **7.4 PDF**

* Add a compact row under “Forecast Insights”:  
   `Accuracy (4w): sMAPE 12% | Coverage 0.82 (target 0.80)`  
* Add a one-liner near confidence:  
   `Confidence adjusted −12 pts due to recent forecast error.`

---

## **8\) Integration with Spec \#1 (Reliability)**

* If **NO\_LEADS / LOW\_CLICKS / LOW\_CONVERSIONS** active for a metric:  
  * Skip accuracy update for that week (mark sample `partial`).  
  * Don’t punish confidence; instead **cap** it (e.g., ≤ 60\) with note “Data reliability low; awaiting samples.”

---

## **9\) API / Code Sketch (TypeScript)**

### **9.1 Computing accuracy for a completed sample**

function computeErrors(p50: number\[\], p10: number\[\]|undefined, p90: number\[\]|undefined, actual: number\[\]) {  
  const n \= Math.min(p50.length, actual.length);  
  const eps \= 1e-6;

  const mape \= Array.from({length:n}, (\_,i)=\> Math.abs((actual\[i\]-p50\[i\]) / (Math.abs(actual\[i\]) \+ eps))).reduce((a,b)=\>a+b,0) / n;  
  const smape \= Array.from({length:n}, (\_,i)=\> {  
    const num \= Math.abs(actual\[i\]-p50\[i\]);  
    const den \= (Math.abs(actual\[i\]) \+ Math.abs(p50\[i\]))/2 \+ eps;  
    return num/den;  
  }).reduce((a,b)=\>a+b,0) / n;

  let coverage: number|undefined;  
  let pinP10: number|undefined, pinP50: number|undefined, pinP90: number|undefined;

  if (p10 && p90) {  
    let inBand \= 0;  
    let sum10=0, sum50=0, sum90=0;  
    for (let i=0;i\<n;i++){  
      const a=actual\[i\], f50=p50\[i\];  
      const f10=p10\[i\] ?? f50, f90=p90\[i\] ?? f50;  
      if (a\>=Math.min(f10,f90) && a\<=Math.max(f10,f90)) inBand++;  
      // pinball  
      const e50 \= a \- f50; sum50 \+= e50 \>= 0 ? 0.5\*e50 : (0.5-1)\*e50; // MAE equivalent  
      if (p10) { const e10 \= a \- f10; sum10 \+= e10 \>= 0 ? 0.1\*e10 : (0.1-1)\*e10; }  
      if (p90) { const e90 \= a \- f90; sum90 \+= e90 \>= 0 ? 0.9\*e90 : (0.9-1)\*e90; }  
    }  
    coverage \= inBand / n;  
    pinP50 \= sum50 / n;  
    pinP10 \= p10 ? (sum10 / n) : undefined;  
    pinP90 \= p90 ? (sum90 / n) : undefined;  
  }

  return { mape, smape, coverage, pinP10, pinP50, pinP90 };  
}

### **9.2 Adjusting confidence**

function adjustConfidence(baseScore: number, recent: {mape?: number, coverage?: number}\[\]): {score: number, level: 'High'|'Moderate'|'Low', factors: Record\<string,number\>, note: string} {  
  const mapes \= recent.map(r=\>r.mape).filter((x): x is number \=\> x\!=null);  
  const covs  \= recent.map(r=\>r.coverage).filter((x): x is number \=\> x\!=null);

  const mape \= mapes.length ? mapes.reduce((a,b)=\>a+b,0)/mapes.length : 0;  
  const cov  \= covs.length ? covs.reduce((a,b)=\>a+b,0)/covs.length : undefined;  
  const targetCov \= 0.80;

  const penMAPE \= Math.min(1, Math.pow((mape || 0)/0.20, 1.25));  
  const penCov  \= cov==null ? 0 : (cov \< targetCov ? Math.min(0.25, (targetCov-cov)\*0.8) : Math.max(-0.10, \-(cov-targetCov)\*0.5));

  const penalty \= Math.max(0, Math.min(1, 0.7\*penMAPE \+ 0.3\*Math.max(0, penCov)));  
  const score \= Math.round(baseScore \* (1 \- 0.6\*penalty));  
  const level: 'High'|'Moderate'|'Low' \= score\>=80?'High':score\>=60?'Moderate':'Low';

  const note \= cov==null  
    ? \`Adjusted for recent point error (MAPE ${(mape\*100).toFixed(1)}%).\`  
    : \`Adjusted for error (MAPE ${(mape\*100).toFixed(1)}%) and coverage ${(cov\*100).toFixed(0)}% vs ${targetCov\*100}%.\`;

  return { score, level, factors: { recent\_mape: mape, coverage: cov ?? NaN }, note };  
}

---

## **10\) UI/Copy (client-facing)**

* **Chip:** “Accuracy (last 4): sMAPE 12% • Coverage 0.82 / 0.80 target”  
* **Confidence popover:** “Adjusted from 86 → 74 due to recent MAPE 22% (above 20% threshold). Forecast intervals were a bit narrow.”  
* **FAQ tooltip:** “BenchBot forecasts are model-based projections. Accuracy is monitored weekly; confidence adjusts automatically based on recent performance.”

---

## **11\) Governance & Guardrails**

* **Early days**: If \<2 completed samples for a metric/horizon → *do not* adjust; show “Insufficient history; using base confidence.”  
* **Outliers**: Winsorize daily absolute errors at p95 to prevent a single outage from tanking confidence.  
* **Reliability interplay**: If Reliability is low for the target week, cap confidence (≤60) instead of penalizing from accuracy.  
* **Versioning**: Include `model_version` in `AccuracySample` so you can compare accuracy across model upgrades.

---

## **12\) QA Checklist**

* \[ \] A week after a forecast, actuals backfill and the sample moves from **pending** → **complete**.  
* \[ \] With four completed samples, **summary** shows average sMAPE and coverage.  
* \[ \] If last week’s 7-day forecast error jumps to \~30%, **current** confidence drops (e.g., −10 to −25 pts), with a clear note.  
* \[ \] Intervals too narrow (coverage \~0.55–0.65) → confidence decreases \+ calibration note.  
* \[ \] Minimal or no data (per Spec \#1) → accuracy not used; confidence capped and warning shown.  
* \[ \] PDF mirrors web chips/notes; remains compact.

---

## **13\) Enhancements (optional, high impact)**

* **CRPS** (Continuous Ranked Probability Score) as a holistic metric for the full distribution (if you keep full quantiles).  
* **Temporal weighting** for recent samples (give last 2 weeks double weight).  
* **Segmented accuracy** (by channel/campaign) if you forecast at sub-aggregate levels.  
* **Model auto-calibration**: If coverage is consistently low, widen bands by \+10–20% until coverage meets target; persisted per client.

---

Want me to move on to **Spec \#3: Zero-Lead Handling & “Gathering Data” states** next?

