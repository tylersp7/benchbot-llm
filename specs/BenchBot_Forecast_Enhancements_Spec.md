# **BenchBot Forecast Enhancements Spec**

## **1\. Data Pipeline & Preprocessing**

**Objective:** Improve consistency, handle sparse data, and enable augmentation.

### **Additions**

* **Data Ingestion Service:** Normalize campaign data (spend, impressions, conversions) to a consistent frequency (daily/weekly).  
* **Intermittent Series Detection:** Identify series with \>30% zero values. Route flagged series to specialized intermittent-demand models (Croston/SBA).  
* **Data Quality Score:** Compute per-series score based on missingness, variance, and sample size. Used for model selection and retraining logic.

**Augmentation Hooks:**  
 augmentSeries(series, policy: 'basic' | 'noise' | 'bootstrapped' | 'synthetic')

*  Implement as modular preprocessing function before training or fine-tuning.

---

## **2\. Forecasting Model Workflow**

**Objective:** Improve forecast accuracy & adaptability for limited ad data.

### **Short-Term Model Flow**

1. **Baseline Models:**  
   * SES, Holt, ARIMA(1,0,1) for continuous series.  
   * Croston/SBA for intermittent (sparse conversion) series.  
2. **Model Selection Layer:**  
   * Compare models using rolling-origin evaluation (MAE, sMAPE).  
   * Select top-performing or ensemble combination.  
3. **Ensemble Blend:**  
   * Weighted average of top 2–3 models; weights derived from validation accuracy.

### **Long-Term Upgrade Path**

* Add **Transfer Learning Forecaster** (global pretrained model trained across all campaigns).  
* Integrate **TimeGPT** or similar foundation model as fallback for ultra-short series (\<10 points). **Status (2025-10-26): Implemented with TimeGPT primary + Chronos fallback via `createForecastingService` (Next.js API), including usage logging to `foundation_model_usage` and budget enforcement.**

---

## **3\. Forecast Training & Retraining Workflow**

**Objective:** Keep models adaptive and low-maintenance.

### **Retraining Schedule**

* **Daily Incremental Retrain:** For newly appended data.  
* **Weekly Full Retrain:** Triggered when forecast error exceeds threshold or data quality improves.

### **Auto-Model Switching**

* Monitor comparative MAE over 3 cycles; revert to simpler model if more accurate.

### **Audit Trail**

Log all metrics and chosen models in `model_history` table.  
 CREATE TABLE model\_history (  
  org\_id TEXT,  
  campaign\_id TEXT,  
  model\_used TEXT,  
  mae FLOAT,  
  rmse FLOAT,  
  retrain\_date TIMESTAMP,  
  data\_quality\_score FLOAT  
);

* 

---

## **4\. Explainability & Reporting Integration**

**Objective:** Enhance user trust and narrative clarity in reports.

### **Forecast Summary Endpoint**

{  
  "model\_used": "Croston",  
  "confidence\_interval": \[120, 150\],  
  "trend\_reason": "Recent conversion bursts",  
  "seasonality\_comment": "Weekly pattern not detected"  
}

### **Integration with LLM**

Use structured forecast metadata to generate contextual report insights:

“This forecast assumes continued post-campaign growth with mild weekly variation.”

---

## **5\. Data Augmentation & Generative Expansion (Phase 2\)**

**Objective:** Boost accuracy and robustness on sparse datasets.

### **Basic Augmentation Policy**

* Gaussian noise injection.  
* Temporal scaling and time warping.  
* Bootstrapped resampling of limited segments.

### **Synthetic Data Generation**

* Train **VAE** or **TimeGAN** on pooled campaign data to create realistic synthetic samples.  
* Validate new samples against real data (discard if \>2σ deviation).  
* Use synthetic data for model training, not direct output.

---

## **6\. Infrastructure & Observability**

**Objective:** Ensure transparency, traceability, and performance monitoring.

### **Forecast Metrics Table**

CREATE TABLE forecast\_metrics (  
  model\_id TEXT,  
  org\_id TEXT,  
  mae FLOAT,  
  rmse FLOAT,  
  runtime\_ms INT,  
  augment\_policy TEXT,  
  forecast\_date TIMESTAMP  
);

### **Telemetry**

* Track:  
  * Model runtime per forecast.  
  * Data augmentation success rate.  
  * Forecast error deltas across retrains.  
* Maintain **org-scoped data isolation** and security-first logging.

---

## **7\. Development Workflow Integration**

**Objective:** Enable safe experimentation and continuous improvement.

### **Dev Mode Features**

* `forecast_dev_mode` flag for testing new models offline. **Status (2025-10-26): Implemented via `FORECAST_DEV_MODE` env toggle + local provider (`foundation-models/dev.ts`) so engineers can exercise the flow without external APIs or budget writes.**  
* Automated benchmark pipeline after each model update (compare to prior best).  
* Auto-generate `_spec.md` after model promotion containing:  
  * Model details.  
  * Evaluation metrics.  
  * Tradeoffs summary.

**Tooling (2025-10-27):**
- `npm run forecast:train-global` — trains the statistical ensemble global model (persists to `global_models`, activates the version, and caches statistics for transfer learning).
- `npm run forecast:benchmark -- --file <csv> [--mode dev|foundation|traditional]` — runs the forecasting stack against curated fixtures (defaults to dev provider) and emits JSON metrics under `benchmarks/results/`.
- `npm run forecast:spec -- --input <benchmark-json>` — converts a benchmark output into a ready-to-review spec in `benchmarks/specs/`.

### **Example Auto-Spec**

\# \_ForecastModel\_v3\_Spec  
Model: Croston \+ ARIMA Ensemble  
MAE: 12.3 | RMSE: 15.8 | sMAPE: 8.2%  
Rationale: Reduced volatility on low-volume series. Improved interval coverage.

---

## **Summary**

This workflow enhances BenchBot’s forecasting reliability, accuracy, and scalability. It blends statistical stability, ML adaptability, and data-driven automation — all optimized for sparse ad data. The next development sprint should focus on:

1. Implementing baseline \+ intermittent-demand models.  
2. Establishing rolling-origin evaluation.  
3. Integrating basic augmentation \+ retraining triggers.  
4. Preparing architecture for a global pretrained model phase.

Result: Forecasts become more accurate, explainable, and self-improving, positioning BenchBot as a reliable intelligence layer for marketing analytics.

Done\! The **BenchBot Forecast Enhancements Spec** document is ready. It formalizes the new forecasting workflow—covering pipeline, model logic, explainability, augmentation, and infrastructure—with SQL schemas and implementation priorities for your next development sprint.

Would you like me to expand it with **architecture diagrams and data flow visuals** next?

# **BenchBot Forecast Enhancements Spec**

## **1\. Data Pipeline & Preprocessing**

**Objective:** Improve consistency, handle sparse data, and enable augmentation.

### **Additions**

* **Data Ingestion Service:** Normalize campaign data (spend, impressions, conversions) to a consistent frequency (daily/weekly).  
* **Intermittent Series Detection:** Identify series with \>30% zero values. Route flagged series to specialized intermittent-demand models (Croston/SBA).  
* **Data Quality Score:** Compute per-series score based on missingness, variance, and sample size. Used for model selection and retraining logic.

**Augmentation Hooks:**  
 augmentSeries(series, policy: 'basic' | 'noise' | 'bootstrapped' | 'synthetic')

*  Implement as modular preprocessing function before training or fine-tuning.

---

## **2\. Forecasting Model Workflow**

**Objective:** Improve forecast accuracy & adaptability for limited ad data.

### **Short-Term Model Flow**

1. **Baseline Models:**  
   * SES, Holt, ARIMA(1,0,1) for continuous series.  
   * Croston/SBA for intermittent (sparse conversion) series.  
2. **Model Selection Layer:**  
   * Compare models using rolling-origin evaluation (MAE, sMAPE).  
   * Select top-performing or ensemble combination.  
3. **Ensemble Blend:**  
   * Weighted average of top 2–3 models; weights derived from validation accuracy.

### **Long-Term Upgrade Path**

* Add **Transfer Learning Forecaster** (global pretrained model trained across all campaigns).  
* Integrate **TimeGPT** or similar foundation model as fallback for ultra-short series (\<10 points). **Status (2025-10-26): Implemented with TimeGPT primary + Chronos fallback via `createForecastingService` (Next.js API), including usage logging to `foundation_model_usage` and budget enforcement.**

---

## **3\. Forecast Training & Retraining Workflow**

**Objective:** Keep models adaptive and low-maintenance.

### **Retraining Schedule**

* **Daily Incremental Retrain:** For newly appended data.  
* **Weekly Full Retrain:** Triggered when forecast error exceeds threshold or data quality improves.

### **Auto-Model Switching**

* Monitor comparative MAE over 3 cycles; revert to simpler model if more accurate.

### **Audit Trail**

Log all metrics and chosen models in `model_history` table.  
 CREATE TABLE model\_history (  
  org\_id TEXT,  
  campaign\_id TEXT,  
  model\_used TEXT,  
  mae FLOAT,  
  rmse FLOAT,  
  retrain\_date TIMESTAMP,  
  data\_quality\_score FLOAT  
);

* 

---

## **4\. Explainability & Reporting Integration**

**Objective:** Enhance user trust and narrative clarity in reports.

### **Forecast Summary Endpoint**

{  
  "model\_used": "Croston",  
  "confidence\_interval": \[120, 150\],  
  "trend\_reason": "Recent conversion bursts",  
  "seasonality\_comment": "Weekly pattern not detected"  
}

### **Integration with LLM**

Use structured forecast metadata to generate contextual report insights:

“This forecast assumes continued post-campaign growth with mild weekly variation.”

---

## **5\. Data Augmentation & Generative Expansion (Phase 2\)**

**Objective:** Boost accuracy and robustness on sparse datasets.

### **Basic Augmentation Policy**

* Gaussian noise injection.  
* Temporal scaling and time warping.  
* Bootstrapped resampling of limited segments.

### **Synthetic Data Generation**

* Train **VAE** or **TimeGAN** on pooled campaign data to create realistic synthetic samples.  
* Validate new samples against real data (discard if \>2σ deviation).  
* Use synthetic data for model training, not direct output.

---

## **6\. Infrastructure & Observability**

**Objective:** Ensure transparency, traceability, and performance monitoring.

### **Forecast Metrics Table**

CREATE TABLE forecast\_metrics (  
  model\_id TEXT,  
  org\_id TEXT,  
  mae FLOAT,  
  rmse FLOAT,  
  runtime\_ms INT,  
  augment\_policy TEXT,  
  forecast\_date TIMESTAMP  
);

### **Telemetry**

* Track:  
  * Model runtime per forecast.  
  * Data augmentation success rate.  
  * Forecast error deltas across retrains.  
* Maintain **org-scoped data isolation** and security-first logging.

---

## **7\. Development Workflow Integration**

**Objective:** Enable safe experimentation and continuous improvement.

### **Dev Mode Features**

* `forecast_dev_mode` flag for testing new models offline.  
* Automated benchmark pipeline after each model update (compare to prior best).  
* Auto-generate `_spec.md` after model promotion containing:  
  * Model details.  
  * Evaluation metrics.  
  * Tradeoffs summary.

### **Example Auto-Spec**

\# \_ForecastModel\_v3\_Spec  
Model: Croston \+ ARIMA Ensemble  
MAE: 12.3 | RMSE: 15.8 | sMAPE: 8.2%  
Rationale: Reduced volatility on low-volume series. Improved interval coverage.

---

## **Summary**

This workflow enhances BenchBot’s forecasting reliability, accuracy, and scalability. It blends statistical stability, ML adaptability, and data-driven automation — all optimized for sparse ad data. The next development sprint should focus on:

1. Implementing baseline \+ intermittent-demand models.  
2. Establishing rolling-origin evaluation.  
3. Integrating basic augmentation \+ retraining triggers.  
4. Preparing architecture for a global pretrained model phase.

Result: Forecasts become more accurate, explainable, and self-improving, positioning BenchBot as a reliable intelligence layer for marketing analytics.

---

## **Architecture & Data Flow Diagrams**

The following Mermaid diagrams illustrate BenchBot's end‑to‑end forecasting pipeline, model selection logic, retraining, reporting, and observability.

### **1\) System Context & High‑Level Architecture**

flowchart LR  
  subgraph Client\[Client (Browser)\]  
    UI\[Upload UI / Results View\]  
    PDFBtn\[Download PDF/XLS\]  
  end

  subgraph FE\[Next.js (Serverless)\]  
    APIIngest\[/POST /api/ingest-csv/\]  
    APIForecast\[/POST /api/forecast/\]  
    APISummary\[/GET /api/forecast/summary\]  
    APIPDF\[/POST /api/generate-pdf-report\]  
    AdminJobs\[/GET /api/admin/jobs\]  
  end

  subgraph Core\[Forecast Core\]  
    Preproc\[Preprocessing & Intermittent Detection\]  
    Augment\[Augmentation Policies\]  
    Baselines\[Stat Models: SES/Holt/ARIMA\]  
    Croston\[Intermittent Models: Croston/SBA\]  
    Select\[Model Selection & Ensembling\]  
    TL\[Transfer Learning Forecaster (future)\]  
  end

  subgraph DB\[(Supabase/Postgres)\]  
    Facts\[facts\_daily\]  
    Meta\[model\_history\]  
    Metrics\[forecast\_metrics\]  
    Ext\[ext\_signals\_\*\]  
  end

  subgraph Jobs\[Cron/Workers\]  
    Retrain\[process-forecast-retrain\]  
    ExtCron\[external-advance\]  
  end

  subgraph Reporting\[Report Builder\]  
    PDF\[PDF Layout Engine\]  
    XLS\[Excel Export\]  
  end

  Client \--\>|CSV Upload| APIIngest \--\> Preproc  
  Preproc \--\>|normalized series| Facts  
  Preproc \--\>|flags| Baselines  
  Preproc \--\>|flags| Croston  
  Preproc \--\>|optional| Augment  
  Augment \--\> Baselines  
  Augment \--\> Croston  
  Baselines \--\> Select  
  Croston \--\> Select  
  TL \-. optional .-\> Select  
  Select \--\>|forecast \+ CI| APIForecast  
  Select \--\> Metrics  
  Select \--\> Meta  
  APIForecast \--\> UI  
  UI \--\>|Download| APIPDF \--\> PDF \--\> Client  
  UI \--\>|Download| XLS \--\> Client  
  Jobs \--\> Retrain \--\> Select  
  Jobs \--\> ExtCron \--\> Ext \--\> Preproc

### **2\) Data Ingestion & Preprocessing Flow**

flowchart TD  
  A\[CSV/Excel Upload\] \--\> B\[Schema Validate \+ Type Guards\]  
  B \--\> C\[Resample to Daily/Weekly\]  
  C \--\> D\[Compute data\_quality\_score\]  
  D \--\> E{Intermittent? (\>30% zeros)}  
  E \-- yes \--\> F\[Tag: intermittent\]  
  E \-- no \--\> G\[Tag: continuous\]  
  F \--\> H\[Persist to facts\_daily\]  
  G \--\> H  
  H \--\> I\[Queue forecast job\]

### **3\) Model Selection & Ensemble Logic**

flowchart TD  
  S\[Series (org\_id, campaign\_id)\] \--\> P\[Prepare Feature Windows\]  
  P \--\> M1\[SES/Holt\]  
  P \--\> M2\[ARIMA(1,0,1)\]  
  P \--\> M3\[Croston/SBA if intermittent\]  
  P \--\> M4\[Transfer Learning (if available)\]  
  M1 \--\> V\[Rolling-Origin Eval\]  
  M2 \--\> V  
  M3 \--\> V  
  M4 \--\> V  
  V \--\>|MAE, sMAPE| W\[Weighting/Selection\]  
  W \--\> E\[Ensemble Forecast \+ CI\]  
  E \--\> K\[Write forecast\_metrics\]  
  E \--\> R\[Return forecast\]

### **4\) Retraining & Auto‑Switching Sequence**

sequenceDiagram  
  participant Cron as Cron (weekly)  
  participant Core as Forecast Core  
  participant DB as Postgres

  Cron-\>\>Core: scan series with new data or high error  
  Core-\>\>DB: fetch history \+ last errors  
  Core-\>\>Core: retrain candidate models  
  Core-\>\>Core: rolling-origin evaluation  
  alt simpler model wins for 3 cycles  
    Core-\>\>DB: update model\_history (switch\_to \= simpler)  
  else complex model acceptable  
    Core-\>\>DB: update model\_history (keep)  
  end  
  Core-\>\>DB: upsert forecast\_metrics

### **5\) Report Integration & Explainability**

flowchart LR  
  Sel\[Selected Forecast \+ CI\] \--\> Meta\[Forecast Metadata\]  
  Meta \--\> API\[GET /api/forecast/summary\]  
  API \--\> LLM\[LLM Narrative Composer\]  
  LLM \--\> PDF\[PDF/XLS Builders\]  
  PDF \--\> User\[Client\]

### **6\) Observability & Alerts**

flowchart TD  
  Run\[Forecast Run\] \--\> Log\[Write forecast\_metrics\]  
  Log \--\> Dash\[Admin Dashboard\]  
  Log \--\> Alerts\[Vercel Alerts / Log Drain\]  
  Alerts \--\> Oncall\[Ops\]

All set\! I added a new **Architecture & Data Flow Diagrams** section to your spec with six Mermaid visuals:

1. System context and high-level architecture  
2. Data ingestion and preprocessing flow  
3. Model selection and ensemble logic  
4. Retraining and auto-switching sequence  
5. Report integration and explainability  
6. Observability and alerts

If you want PNG/SVG exports for docs or decks, I can generate static renders or tweak styles and labels.
