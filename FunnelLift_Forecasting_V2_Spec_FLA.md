\# FunnelLift Forecasting V2 Specification

\#\# Objective  
Upgrade the existing BenchBot forecasting to a more robust, explainable, and adaptable forecasting engine that works for both:  
\- Marketing agency users (Full Pro Mode)  
\- Small business owners (Essentials Mode)

Forecasting V2 must:  
\- Handle data sparseness  
\- Auto-select the correct model per metric  
\- Provide readable explanations (“why this forecast?”)  
\- Produce confidence intervals  
\- Incorporate public \+ competitive data signals

\---

\#\# Forecasting Workflow Overview  
1\. Pull unified metrics from \`metrics\_unified\`  
2\. Determine model suitability per metric  
3\. Apply failover strategies when data is weak  
4\. Apply external/contextual correction factors  
5\. Calculate short-term (7-day), mid-term (30-day), long-term (90-day) forecasts  
6\. Store forecasts in \`forecast\_series\`  
7\. Produce natural-language explanation block

\---

\#\# Model Selection Logic  
\#\#\# Primary Models  
\- Holt-Winters Exponential Smoothing (seasonality, non-linear trends)  
\- ARIMA-auto (for stable, non-seasonal series)  
\- Regression \+ Time Features (for short histories)  
\- Prophet-lite (only for Pro mode; optional)

\#\#\# Low-Data Mode (Essentials & fallback)  
Use:  
\- SES (Simple Exponential Smoothing)  
\- Naïve last-value baseline (for ultra-thin data)  
\- Moving-average smoothing

\---

\#\# Confidence Score Calculation  
Confidence is a combination of:  
\- Data quality (completeness, noise)  
\- History window length  
\- Model fit error (RMSE)  
\- Volatility index

Formula:

confidence \= w1*history\_score \+ w2*volatility\_penalty \+ w3\*rmse\_score

`Interpretation levels:`  
`- 80%+ → High confidence`  
`- 60–79% → Medium`  
`- < 60% → Low (“insufficient data: interpret with caution”)`

`---`

`## Explainability Output (Generated per forecast)`  
`Must include:`  
`- Data window analyzed`  
`- Seasonality/trend detected`  
`- If low-data fallback was used`  
`- Confidence rationale`  
`- Specific factors influencing trend (competitors, seasonality, macro data)`  
`- Plain-language forecast summary (“expect +12% conversion growth next month”)`

`Essentials version:`  
`- Uses simplified language`  
`- Provides 2–3 sentences max`

`---`

`## DB Updates`  
`` `forecast_series` ``  
`| id | org_id | metric | date | actual | forecast | lower_ci | upper_ci | model_used | confidence | notes |`

`` `forecast_runs` ``  
`Tracks each forecasting execution and metadata.`

`---`

`## Acceptance Criteria`  
`- [ ] Forecasts succeed even with thin data (< 14 days).`  
`- [ ] Explainability works for both Essentials and Pro.`  
`- [ ] Forecasts update within 1–2 seconds per metric.`  
`- [ ] Confidence metric displayed next to forecast line.`  
`- [ ] Seasonal effects detected automatically where possible.`

`---`

`## Implementation Notes`  
`- Use a shared forecasting library file to keep logic centralized.`  
`- Run forecasting asynchronously on data update via cron.`  
`- Essentials should never surface statistical jargon.`  
