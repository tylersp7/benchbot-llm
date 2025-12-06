\# Public Data Integration Specification

\#\# Objective  
Incorporate publicly available datasets to improve context, forecasting accuracy, and recommendations.    
No paid APIs required.

\---

\#\# Supported Public Data Sources  
1\. \*\*Google Trends\*\*    
   \- Keyword popularity    
   \- Geographic breakdown    
   \- Industry filters

2\. \*\*Bureau of Labor Statistics (BLS)\*\*    
   \- Employment levels    
   \- Wage trends    
   \- Regional economic indicators    
   \- Seasonal patterns

3\. \*\*Census Household & Business Data\*\*    
   \- Income    
   \- Household counts    
   \- Business density per ZIP

4\. \*\*Federal Reserve Economic Data (FRED)\*\*    
   \- CPI (inflation)    
   \- Consumer spending indexes    
   \- Industry confidence indicators

5\. \*\*State-level public datasets\*\*    
   \- Small business statistics    
   \- Ad spend seasonality (if available)

\---

\#\# Functional Requirements

\#\#\# 1\. Data Import Layer  
New cron route:  
\`/api/cron/pull-public-data\`

Fetches and stores new data weekly.

\#\#\# 2\. Normalization Tables  
\`public\_data\_categories\`  
| id | name | source | description |

\`public\_data\_points\`  
| id | category\_id | geo | date | value |

Geo format:  
\- zip  
\- county  
\- state  
\- national

\#\#\# 3\. Integration With Forecasting  
Forecast engine should:  
\- Adjust confidence based on macro volatility  
\- Detect seasonal trends  
\- Compare business performance vs. industry baselines  
\- Enhance recommendation sections (“your cost-per-click is 14 percent below regional average”)

\#\#\# 4\. Integration With Dashboard Widgets  
Widgets that benefit:  
\- Geo maps    
\- Seasonal charts    
\- Benchmarking KPIs    
\- Insights panel

\#\#\# 5\. Essentials Mode Simplification  
Show only:  
\- Simple benchmarks (“You’re above/below average for your area”)  
\- Plain-text seasonal notes

\---

\#\# Acceptance Criteria  
\- \[ \] Data fetch succeeds even when public APIs throttle.  
\- \[ \] Public data does not delay dashboard load.  
\- \[ \] Forecasts incorporate public trends correctly.  
\- \[ \] Geo widgets show public baselines visually.

\---

\#\# Implementation Notes  
\- Cache raw responses to avoid re-fetching daily.  
\- Provide clean error messages if sources fail.  
\- Use batching to avoid rate limits.

