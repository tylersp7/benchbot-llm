\# Data Source Normalization Specification

\#\# Objective  
Create a unified way to ingest, map, and normalize data from:  
\- Google Ads  
\- GA4  
\- Meta Ads  
\- TikTok Ads  
\- CSV uploads (generic)  
\- Future sources (CRM, Sales, Bookkeeping)

This powers forecasting, widgets, and recommendations.

\---

\#\# System Overview  
Multiple heterogeneous sources → Normalization Layer → Unified Metrics → Dashboard & Forecast Engine.

\---

\#\# Functional Requirements

\#\#\# 1\. Data Source Repository ("Parking Lot")  
Create \`data\_sources\` table:  
| id | org\_id | source\_type | status | metadata\_json | created\_at |

\#\#\# 2\. Field Mapping Layer  
For CSV / unknown schemas:  
\- User maps columns → standard metrics  
\- Save mapping as \`metric\_mapping\` records

\#\#\# 3\. Unified Metrics Table  
New table: \`metrics\_unified\`  
| id | org\_id | date | metric\_name | metric\_value | source\_id |

Examples:  
\- clicks  
\- impressions  
\- cost  
\- conversions  
\- revenue

\#\#\# 4\. ETL Transformers  
One transformer per source:  
\- \`transform\_google\_ads()\`  
\- \`transform\_ga4()\`  
\- \`transform\_meta\_ads()\`  
\- \`transform\_csv\_generic()\`

Output must match unified schema.

\#\#\# 5\. Data Quality Rules  
Warn user if:  
\- Missing key fields (date, cost)  
\- Zero conversions across entire dataset  
\- Very small data window (\< 5 days)

These feed forecasting confidence.

\---

\#\# Acceptance Criteria  
\- \[ \] New sources can be added without changing dashboard code.  
\- \[ \] CSV mapping UI works for arbitrary schemas.  
\- \[ \] All data stored in normalized format.  
\- \[ \] Forecasting engine sees consistent tables regardless of source.

\---

\#\# Implementation Notes  
\- Use Supabase row-level security per org.  
\- Use background jobs (cron) for expensive transforms.

