\# Dashboard Auto-Generation Specification

\#\# Objective  
Automatically create a default dashboard per user/org based on:  
\- Industry  
\- Goals  
\- Geography  
\- Connected data sources  
\- User skill level (Beginner → Advanced)

This system reduces onboarding friction, especially for FunnelLift Essentials.

\---

\#\# Inputs  
\- \`user\_onboarding\_answers\`  
\- Connected data source metadata  
\- Industry presets (yaml or DB)  
\- KPI inference from onboarding

\---

\#\# Output  
A structured \`dashboard\_config\` JSON:

{  
"mode": "essentials",  
"widgets": \[  
{ "id": "w\_revenue\_trend", "position": 1 },  
{ "id": "w\_forecast\_chart", "position": 2 },  
{ "id": "w\_top\_channels", "position": 3 },  
{ "id": "w\_geo\_map", "position": 4 },  
...  
\],  
"kpis": \["revenue", "cost", "conversion\_rate"\],  
"industry": "home\_services",  
"geo": "local",  
"data\_sources": \["google\_ads", "google\_analytics"\]  
}

\---

\#\# Functional Requirements

\#\#\# 1\. Widget Selection Engine  
Rules:  
\- Essentials → 3–7 widgets  
\- Pro → unlimited widgets  
\- Industry presets:  
  \- Home Services → calls, leads, map  
  \- Ecommerce → ROAS, revenue trend, cart funnel  
  \- Professional Services → leads forecasting, cost curve

\#\#\# 2\. Chart Type Auto-Selection  
Based on metric characteristics:  
\- Time series → line or area chart  
\- Category metrics → bar chart  
\- Geo → map  
\- Forecast → dual line (actual \+ projected)

\#\#\# 3\. Data Quality Validation  
Widgets hidden if:  
\- Too few rows (\< 7 days of data)  
\- Too many missing values  
\- Not enough conversion activity

\#\#\# 4\. Forecast Widget Always Added  
But:  
\- Show a “collecting data” message when insufficient data exists  
\- Use fallback forecasting when needed

\#\#\# 5\. Widget Editing (Pro Only)  
Users can:  
\- Add/remove widgets  
\- Change chart type  
\- Select custom KPIs  
\- Move widgets around

Essentials users:  
\- Can toggle visibility but cannot create arbitrary widgets.

\---

\#\# Acceptance Criteria  
\- \[ \] Every org gets a dashboard within 2 seconds after onboarding.  
\- \[ \] Widgets adjust correctly when data sources change.  
\- \[ \] No broken widgets if data is missing.  
\- \[ \] Forecast widget appears for all users.  
\- \[ \] Essentials dashboards remain simple and clean.

\---

\#\# Implementation Notes  
\- Use JSON schema validation for \`dashboard\_config\`.  
\- Keep widget definitions in \`/schemas/widgets/\*.json\`.  
\- Add a \`/api/dashboard/regenerate\` endpoint for refreshing config.

\---

\#\# Functional Requirements

\#\#\# 1\. Widget Selection Engine  
Rules:  
\- Essentials → 3–7 widgets  
\- Pro → unlimited widgets  
\- Industry presets:  
  \- Home Services → calls, leads, map  
  \- Ecommerce → ROAS, revenue trend, cart funnel  
  \- Professional Services → leads forecasting, cost curve

\#\#\# 2\. Chart Type Auto-Selection  
Based on metric characteristics:  
\- Time series → line or area chart  
\- Category metrics → bar chart  
\- Geo → map  
\- Forecast → dual line (actual \+ projected)

\#\#\# 3\. Data Quality Validation  
Widgets hidden if:  
\- Too few rows (\< 7 days of data)  
\- Too many missing values  
\- Not enough conversion activity

\#\#\# 4\. Forecast Widget Always Added  
But:  
\- Show a “collecting data” message when insufficient data exists  
\- Use fallback forecasting when needed

\#\#\# 5\. Widget Editing (Pro Only)  
Users can:  
\- Add/remove widgets  
\- Change chart type  
\- Select custom KPIs  
\- Move widgets around

Essentials users:  
\- Can toggle visibility but cannot create arbitrary widgets.

\---

\#\# Acceptance Criteria  
\- \[ \] Every org gets a dashboard within 2 seconds after onboarding.  
\- \[ \] Widgets adjust correctly when data sources change.  
\- \[ \] No broken widgets if data is missing.  
\- \[ \] Forecast widget appears for all users.  
\- \[ \] Essentials dashboards remain simple and clean.

\---

\#\# Implementation Notes  
\- Use JSON schema validation for \`dashboard\_config\`.  
\- Keep widget definitions in \`/schemas/widgets/\*.json\`.  
\- Add a \`/api/dashboard/regenerate\` endpoint for refreshing config.

