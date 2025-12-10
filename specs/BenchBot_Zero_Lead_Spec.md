It plugs cleanly into the two prior specs (Reliability Warnings \+ Forecast Accuracy/Auto-Confidence) and fixessales-call pain points

---

# **BenchBot — Zero-Lead Handling & “Gathering Data” (Spec \#3)**

## **1\) Goal**

Eliminate misleading KPIs (e.g., **CPL $0.00** when **Leads \= 0**), communicate data readiness clearly (“Gathering data”), and keep recommendations/forecasts safe until minimum samples exist.

---

## **2\) Scope**

Applies anywhere a metric depends on leads/conversions (CPL, CVR, CPA, ROAS proxies), and to sections that derive meaning from them (Insights, Recommendations, Forecasts).

---

## **3\) DTO Additions**

type DataReadiness \=  
  | 'gathering'    // insufficient samples; do not compute derived KPIs  
  | 'limited'      // small samples; show with caution  
  | 'ready';       // safe for decisions

type MetricBlock \= {  
  metric: 'Leads'|'Conversions'|'Spend'|'CPL'|'CVR'|'CPC'|'CPM'|string;  
  current: { value: number | null };  
  previous: { value: number | null };  
  delta?: number | null;  
  trend?: 'up'|'down'|'flat';  
  readiness?: DataReadiness;             // NEW  
  reliability?: MetricReliability;       // from Spec \#1  
  suppressed?: boolean;                  // NEW: renderer hint (hide headline number)  
  suppressedReason?: string;             // copy for tooltip/callout  
};

type ClientReportV2 \= {  
  ...  
  globalReadiness?: DataReadiness;       // overall banner state  
};

---

## **4\) Readiness Rules (deterministic)**

Config defaults (override per client in `reliabilityConfig`):

minClicksForCVR \= 200;  
minConversionsForCVR \= 5;  
minLeadsForCPL \= 5;  
minLookbackDays \= 7;

Decision table (per metric, **current period**):

| Metric | Condition | Readiness | Behavior |
| ----- | ----- | ----- | ----- |
| Leads | `leads === 0` | `gathering` | Show "Gathering data"; set `suppressed=true` for CPL/CVR; add `NO_LEADS` (critical) warning. |
| Leads | `0 < leads < minLeadsForCPL` | `limited` | Show leads count; CPL **N/A** with caution note. |
| Conversions | `conversions === 0` | `gathering` | Show "Gathering data"; CVR **N/A**; add `LOW_CONVERSIONS` (critical if 0). |
| Conversions | `0 < conversions < minConversionsForCVR` | `limited` | Show conversions; CVR **N/A** with caution note. |
| CVR/CPL | `clicks < minClicksForCVR` OR above low-conv/lead conditions | derived | **Do not compute**; set `suppressed=true`; add `LOW_CLICKS`/`LOW_CONVERSIONS` warnings. |
| Any metric | `lookbackDays < minLookbackDays` | downgrade | At most `limited`; add `SHORT_WINDOW` warning. |

Global readiness:

* If any **critical** warning (NO\_LEADS, TRACKING\_SUSPECT) → `globalReadiness="gathering"`.  
* Else if any **caution** warning (LOW\_\* / DATA\_GAP / OUTLIER\_VARIANCE) → `globalReadiness="limited"`.  
* Else → `ready`.

---

## **5\) Computation Guardrails (server logic)**

### **5.1 Safe math**

const safeDivide \= (num?: number|null, den?: number|null) \=\>  
  (den \== null || den \=== 0\) ? null : (num ?? 0)/den;

const normalizeZero \= (v: number, eps=1e-6) \=\> (Math.abs(v) \< eps ? 0 : v);

const fmtMoney \= (v?: number|null) \=\> (v \== null ? 'N/A' : \`$${v.toFixed(2)}\`);  
const fmtPercent \= (d?: number|null) \=\> {  
  if (d \== null || \!isFinite(d)) return '—';  
  const v \= normalizeZero(d);  
  if (v \=== 0\) return '0.0%';  
  return \`${v\>0?'+':'−'}${(Math.abs(v)\*100).toFixed(1)}%\`;  
};

### **5.2 Derivation gates**

* **CPL** \= `safeDivide(spend, leads)` → if `null`, set `suppressed=true`, `suppressedReason="Gathering data — no leads yet."`  
* **CVR** \= `safeDivide(conversions, clicks)` gated by `clicks >= minClicksForCVR && conversions >= minConversionsForCVR`. Otherwise `suppressed=true` with reason.

### **5.3 Insights & Recs safety**

* If a dependent metric is `gathering` or `limited`, prepend a soft disclaimer to the **Insight** sentence:  
  * “Preliminary — limited samples; trends may change with more data.”  
* Recommendations referencing gated metrics append:  
  * “(data readiness: gathering/limited)”

---

## **6\) Forecast & Confidence Interactions**

* **Forecast generation** still runs on leads/conversions **time series** (historic).  
* If current period readiness is `gathering`:  
  * **Display** the forecast bands as “early projection”; add a **yellow info** callout:

     “Insufficient current-period samples; forecast shown for planning only.”

  * **Confidence**: cap `adjustedScore ≤ 60` (Spec \#2), with note “Capped due to data readiness: gathering.”  
* Accuracy backfill: if zeros result from tracking outages, mark forecast sample **partial** (don’t penalize auto-confidence).

---

## **7\) Renderer Rules (Web \+ PDF)**

### **7.1 At the top (global banner)**

* `globalReadiness="gathering"` → amber banner:

   **Gathering data.** Some metrics are suppressed until enough samples are collected.

* `"limited"` → light amber banner:

   **Limited data.** Interpret derived metrics with caution.

### **7.2 KPI tiles**

* For **Leads/Conversions \= 0**:  
  * Value: **“—”** (or “0” if you prefer), sublabel: **“Gathering data”**.  
* For **CPL/CVR** while gated:  
  * Value: **“N/A”**, small tooltip: suppressedReason.  
* Deltas use `fmtPercent`; no “−0.0%”.

### **7.3 Reliability callouts (from Spec \#1)**

* Show below the affected metric with specific reason (LOW\_CLICKS, NO\_LEADS, etc.).

### **7.4 PDF (tiny, bounded callouts)**

* Use your **bounded callout** component (accent bar inside card).  
* Avoid long paragraphs; split into 2–3 short lines to prevent overflow.

---

## **8\) Copy Library (consistent language)**

* **Gathering data** — “No leads recorded yet; derived metrics are temporarily unavailable.”  
* **Limited data** — “Low sample size; results may change as data accumulates.”  
* **SuppressedReason examples:**  
  * “Gathering data — no leads yet.”  
  * “Clicks below 200; CVR unstable.”  
  * “Too few conversions (\<5) to estimate CVR reliably.”

---

## **9\) Test Plan**

### **Unit (server)**

* `Leads=0` ⇒ CPL \= `null`, `suppressed=true`, `readiness='gathering'`, warning `NO_LEADS`.  
* `Leads=3` & `Spend>0` ⇒ CPL `null`, readiness `limited`, LOW\_CONVERSIONS for CVR if conversions\<5.  
* `Clicks=120` & `Conversions=4` ⇒ CVR suppressed, `LOW_CLICKS` \+ `LOW_CONVERSIONS`.  
* `lookbackDays=5` ⇒ `SHORT_WINDOW`, readiness at most `limited`.

### **Snapshot (web/PDF)**

* KPI tiles show **N/A** with tooltip; banner renders; callouts bounded; no overflow of first box.  
* No “$0.00” with zero denominator; no “−0.0%”.

---

## **10\) Telemetry**

* Emit `metric_suppressed` events: `{report_id, metric, reason_code}`.  
* Track `globalReadiness` distribution over time to refine defaults.

---

## **11\) Rollout**

1. Implement server guards & readiness calc (behind feature flag `readiness_v1`).  
2. Update renderers (web & PDF) to honor `suppressed`, `readiness`, and warnings.  
3. Backfill CI fixtures: zero-lead, low-click, normal cases.  
4. Flip flag for internal demo; then enable for all clients.

---

## **12\) Optional Enhancements**

* **Auto-prompt “What to do while gathering data?”**: show 2–3 safe actions (increase traffic, confirm pixel/UTM, broaden targeting).  
* **Channel-aware thresholds**: different minima for display vs search vs paid social.  
* **UI nudges**: small “Next steps” capsule in banner linking to a checklist.

---

