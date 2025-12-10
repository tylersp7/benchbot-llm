\# Geographic Map Widget Specification

\#\# Objective  
Add interactive maps to FunnelLift dashboards with:  
\- County, state, national, or global views  
\- Heatmaps driven by conversion or spend  
\- Drill-down insights  
\- Public data overlays (economic data, household data, industry benchmarks)  
\- Recommendations per region

Maps support both Essentials and Pro modes.

\---

\#\# Functional Requirements

\#\#\# 1\. Map Types  
\- \*\*Local Map\*\*: ZIP-level or county-level shading  
\- \*\*State Map\*\*: All counties of one state  
\- \*\*National Map\*\*: All states  
\- \*\*Global Map\*\*: Country-level

\#\#\# 2\. Metrics Supported  
\- Spend  
\- Clicks  
\- Conversions  
\- Revenue  
\- Conversion rate (derived)  
\- Public data overlays (income, density, economic growth)

\#\#\# 3\. Interactions  
\- Click region → show sidebar metrics panel  
\- Hover → show tooltip  
\- Toggle metrics dropdown  
\- Zoom

\#\#\# 4\. Drill-Down Logic  
National → State → County → ZIP where data exists.

\#\#\# 5\. Recommendations Integration  
Example:  
“You have strong performance in Maricopa County. Consider increasing Meta spend here by 15 percent.”

\#\#\# 6\. Essentials Mode Simplifications  
\- No drill-down; show a single region map  
\- Limited metrics  
\- Simplified recommendations

\---

\#\# Data Requirements  
\#\#\# New table: \`geo\_metrics\`  
| id | org\_id | geo\_type | geo\_code | metric | value | date |

Geo\_code examples:  
\- ZIP (85001)  
\- County FIPS (04013)  
\- State code (AZ)

\#\#\# Public overlays stored in \`public\_data\_points\`.

\---

\#\# Acceptance Criteria  
\- \[ \] Maps load in \< 1.5 seconds.  
\- \[ \] Works on mobile.  
\- \[ \] Forecasted values can appear as dotted gradient overlays.  
\- \[ \] Zero-data regions appear neutral.

\---

\#\# Implementation Notes  
\- Use a lightweight map library: Mapbox Lite or Leaflet.  
\- Preprocess geojson shapes during build for performance.  
\- Cache queries per org to improve speed.

