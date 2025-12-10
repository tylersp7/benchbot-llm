It packages clear disclaimers, objection handling, and consistent copy for both the **website** and **PDF**, so BenchBot speaks like a seasoned agency during demos and real client use.

---

# **BenchBot — Messaging & Sales Readiness (Spec \#4)**

## **1\) Goal**

* Set proper expectations: forecasts \= projections, not guarantees.  
* Explain *why* and *when* to trust (or not trust) results.  
* Provide ready-to-use answers for common sales objections.  
* Keep the website and PDF perfectly consistent.

---

## **2\) Scope**

* Applies to **Forecasts**, **Confidence**, **Insights/Recommendations**, and **Zero-/Low-Data** states.  
* Surfaces in **web UI** and **PDF** with identical wording and styling tokens.

---

## **3\) DTO Additions (lightweight)**

Add a `disclaimers` bundle to your existing report object:

type DisclaimerBlock \= {  
  id: 'forecasts\_are\_projections'  
    | 'data\_readiness'  
    | 'confidence\_adjusts'  
    | 'external\_factors'  
    | 'methodology\_summary';  
  title: string;  
  body: string;           // short paragraph (≤ 2–3 sentences)  
  style?: 'info'|'caution'|'muted';  
  show?: boolean;         // server decides when to render  
};

type SalesFAQ \= {  
  q: string;  
  a: string;              // plain text; short, direct  
  tag?: 'forecast'|'tracking'|'confidence'|'data'|'method';  
};

type ClientReportV2 \= {  
  ...  
  disclaimers?: DisclaimerBlock\[\];  // render near Forecast & Confidence  
  salesFAQ?: SalesFAQ\[\];            // optional section at end of PDF/web  
};

Server decides `show` based on Spec \#1–3 signals (reliability/readiness/accuracy), so frontends only render.

---

## **4\) Core Messages (copy you can paste)**

### **4.1 Forecasts Are Projections**

* **Title:** Forecasts are projections  
* **Body:** *BenchBot uses historical performance and current trends to project likely outcomes. Actual results can vary due to market conditions, competition, or tracking changes. We monitor accuracy weekly and auto-adjust confidence accordingly.*

### **4.2 Data Readiness**

* **Title:** Data readiness affects reliability  
* **Body (gathering):** *Insufficient samples this period (e.g., low clicks/leads). Derived metrics are temporarily unavailable. We’ll surface insights once thresholds are met.*  
* **Body (limited):** *Low sample size — interpret results with caution. Additional data may change trends.*

### **4.3 Confidence Adjusts Over Time**

* **Title:** Confidence adapts to recent accuracy  
* **Body:** *If recent forecasts were off, BenchBot lowers confidence. If accuracy improves, confidence recovers. You can view accuracy and interval coverage for transparency.*

### **4.4 External Factors**

* **Title:** External factors may skew results  
* **Body:** *Seasonality, competitor actions, or promotions can affect performance. Where detected, BenchBot annotates the report.*

### **4.5 Methodology Summary**

* **Title:** How this is calculated  
* **Body:** *Key rates use stabilized formulas (e.g., CVR with minimum-sample rules). Forecasts report median (P50) with upside/downside bands (P10–P90) and backtests for accuracy.*

All bodies are ≤ 2–3 sentences to keep callouts compact, especially in the PDF.

---

## **5\) UI Placement (Web & PDF parity)**

| Component | Placement | Style |
| ----- | ----- | ----- |
| Forecasts Are Projections | At the top of **Forecasts** section | **Muted** info callout (gray/blue accent) |
| Data Readiness | Directly under KPI area if `globalReadiness !== 'ready'` | **Caution** callout (amber accent) |
| Confidence Adjusts | In the **Confidence/Recommendations** header row | Muted info chip or inline note |
| External Factors | Inside Forecasts/Insights when events are attached | Info callout with small “Sources” list |
| Methodology Summary | Footer or collapsible “How this is calculated” | Muted expandable block |

**PDF:** Use your bounded callout style (rounded card \+ short internal accent). Keep each block ≤ \~4 lines to avoid overflow.

---

## **6\) Conditional Display Rules**

// Server-side gating examples:  
show('forecasts\_are\_projections') \= true;  // always on  
show('data\_readiness') \= globalReadiness \!== 'ready';  
show('confidence\_adjusts') \= accuracySummary?.length \> 0 || confidenceCal?.length \> 0;  
show('external\_factors') \= externalEvents?.length \> 0;  
show('methodology\_summary') \= true;

---

## **7\) Sales Objection Handling (FAQ module)**

Add these to `salesFAQ` for a sidebar panel (web) and a compact page at the end (PDF).

1. **“Your forecast was wrong — why trust it?”**  
    *BenchBot shows both accuracy and confidence. If recent error increases, confidence decreases automatically and intervals widen. We also flag low-data periods. That transparency helps decide when to act and when to wait.*

2. **“We had zero leads — is the tracking broken?”**  
    *The report marks zero-lead periods as “Gathering data” and suppresses derived metrics like CPL. BenchBot also checks for anomalies and missing days to catch tracking issues early.*

3. **“What drives the confidence score?”**  
    *Sample size, stability, backtested forecast accuracy (MAPE), and interval coverage. The score updates weekly with new evidence.*

4. **“Do you account for seasonality or competitor changes?”**  
    *We annotate detected external factors and reduce confidence when they likely skew results. Optional integrations (SEMrush/Moz/Ahrefs) expand this signal.*

5. **“Can we see the math?”**  
    *Yes — the report includes a brief methodology and the web app offers a deeper view: rate formulas, smoothing, and forecast backtests.*

6. **“Is this a guarantee?”**  
    *No. It’s a model-based projection with quantified uncertainty. We recommend monitoring and adjusting according to confidence and reliability.*

---

## **8\) Copy Tokens (centralized)**

Put these in a shared `copy.ts` so UI and PDF use the same strings:

export const Copy \= {  
  disclaimers: {  
    forecasts\_are\_projections: {  
      title: 'Forecasts are projections',  
      body: 'BenchBot uses historical performance and current trends to project likely outcomes. Actual results can vary due to market conditions, competition, or tracking changes. We monitor accuracy weekly and auto-adjust confidence accordingly.',  
      style: 'info'  
    },  
    data\_readiness\_gathering: {  
      title: 'Data readiness affects reliability',  
      body: 'Insufficient samples this period (e.g., low clicks/leads). Derived metrics are temporarily unavailable. We’ll surface insights once thresholds are met.',  
      style: 'caution'  
    },  
    data\_readiness\_limited: {  
      title: 'Data readiness affects reliability',  
      body: 'Low sample size — interpret results with caution. Additional data may change trends.',  
      style: 'caution'  
    },  
    confidence\_adjusts: {  
      title: 'Confidence adapts to recent accuracy',  
      body: 'If recent forecasts were off, BenchBot lowers confidence. If accuracy improves, confidence recovers. You can view accuracy and interval coverage for transparency.',  
      style: 'info'  
    },  
    external\_factors: {  
      title: 'External factors may skew results',  
      body: 'Seasonality, competitor actions, or promotions can affect performance. Where detected, BenchBot annotates the report.',  
      style: 'info'  
    },  
    methodology\_summary: {  
      title: 'How this is calculated',  
      body: 'Key rates use stabilized formulas (e.g., CVR with minimum-sample rules). Forecasts report median (P50) with upside/downside bands (P10–P90) and backtests for accuracy.',  
      style: 'muted'  
    }  
  },  
  faq: \[  
    { q: 'Your forecast was wrong — why trust it?', a: 'BenchBot shows both accuracy and confidence. If recent error increases, confidence decreases automatically and intervals widen. We also flag low-data periods. That transparency helps decide when to act and when to wait.', tag: 'forecast' },  
    { q: 'We had zero leads — is the tracking broken?', a: 'The report marks zero-lead periods as “Gathering data” and suppresses derived metrics like CPL. BenchBot also checks for anomalies and missing days to catch tracking issues early.', tag: 'tracking' },  
    { q: 'What drives the confidence score?', a: 'Sample size, stability, backtested forecast accuracy (MAPE), and interval coverage. The score updates weekly with new evidence.', tag: 'confidence' },  
    { q: 'Do you account for seasonality or competitor changes?', a: 'We annotate detected external factors and reduce confidence when they likely skew results. Optional integrations (SEMrush/Moz/Ahrefs) expand this signal.', tag: 'method' },  
    { q: 'Can we see the math?', a: 'Yes — the report includes a brief methodology and the web app offers a deeper view: rate formulas, smoothing, and forecast backtests.', tag: 'method' },  
    { q: 'Is this a guarantee?', a: 'No. It’s a model-based projection with quantified uncertainty. We recommend monitoring and adjusting according to confidence and reliability.', tag: 'forecast' }  
  \]  
};

---

## **9\) Rendering & Styling**

* **Callouts:** use your existing bounded card (rounded, blue/amber/gray accent inside).  
* **Chips:** “Accuracy (4w): sMAPE 12% • Coverage 0.82/0.80” next to Confidence.  
* **PDF:** identical copy; keep blocks ≤ 4 lines to avoid overflow; split long text across pages with your paged-callout helper.

---

## **10\) Governance / Legal**

* Put a **single-line disclaimer** in the footer of both web and PDF:

   *This report contains model-based projections for planning; results are not guaranteed.*

* If a client disables accuracy tracking, hide the “Confidence adapts…” block and do **not** show the accuracy chip.

---

## **11\) Telemetry & A/B (optional)**

* Track `view_disclaimer`, `view_faq`, `clicked_learn_more` with context `{id, location}`.  
* A/B two versions of the “forecasts” copy: concise vs. detailed. Success \= fewer support questions \+ higher report trust (survey).

---

## **12\) QA Checklist**

* Disclaimers render in web & PDF with identical wording and correct styles.  
* Copy switches properly for `gathering` vs `limited`.  
* Confidence chip shows adjusted score \+ short “why”.  
* External factors callout appears only when events exist.  
* PDF page count remains compact; no overflow in callouts.

---

