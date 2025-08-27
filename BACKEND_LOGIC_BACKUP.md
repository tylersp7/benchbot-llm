# Backend Logic Backup - Marketing Partner Features

## Key Business Logic to Migrate

### 1. Metric Calculations (from `benchbot_api.py`)

```python
def kpis_for(df_cur, df_prev):
    """Calculate KPIs including new CPC/CPM metrics"""
    s_cur, s_prev = df_cur.sum(numeric_only=True), df_prev.sum(numeric_only=True)
    
    # Base metrics
    k_cur = {
        "Spend": float(s_cur.get("Spend", 0.0)),
        "Impressions": float(s_cur.get("Impressions", 0.0)),
        "Clicks": float(s_cur.get("Clicks", 0.0)),
        "Leads": float(s_cur.get("Leads", 0.0)),
        "Conversions": float(s_cur.get("Conversions", 0.0)),
    }
    
    # Derived metrics (including new CPC/CPM)
    def safe_ratio(num, den):
        return float(num) / float(den) if den and float(den) != 0 else 0.0
    
    k_cur["CTR"] = safe_ratio(k_cur["Clicks"], k_cur["Impressions"])
    k_cur["CVR"] = safe_ratio(k_cur["Conversions"], k_cur["Clicks"])
    k_cur["CPL"] = safe_ratio(k_cur["Spend"], k_cur["Leads"])
    k_cur["CPA"] = safe_ratio(k_cur["Spend"], k_cur["Conversions"])
    k_cur["CPC"] = safe_ratio(k_cur["Spend"], k_cur["Clicks"])  # NEW
    k_cur["CPM"] = safe_ratio(k_cur["Spend"], k_cur["Impressions"] / 1000.0) if k_cur["Impressions"] > 0 else 0.0  # NEW
    
    return k_cur, k_prev
```

### 2. Spend Change Analysis (from `benchbot_api.py`)

```python
def analyze_spend_change(k_cur, k_prev):
    """AI-powered spend change analysis"""
    reasons = []
    spend_change = ((k_cur['Spend'] - k_prev['Spend']) / k_prev['Spend'] * 100) if k_prev['Spend'] > 0 else 0
    
    if abs(spend_change) < 5:
        return []
    
    if spend_change < -30:
        reasons.append({
            "reason": "Campaign paused or budget exhausted",
            "likelihood": "likely",
            "details": "Spend decreased by more than 30%"
        })
    elif spend_change < -10:
        reasons.append({
            "reason": "Budget reduction or pacing adjustment",
            "likelihood": "likely",
            "details": f"Spend decreased by {abs(spend_change):.1f}%"
        })
    
    return reasons
```

### 3. Anomaly Detection (from `benchbot_api.py`)

```python
def detect_anomalies(k_cur, k_prev):
    """Data quality and anomaly detection"""
    warnings = []
    
    # Low sample size warning
    if k_cur.get('Conversions', 0) < 20:
        warnings.append({
            "type": "low_sample",
            "severity": "medium" if k_cur.get('Conversions', 0) >= 10 else "high",
            "message": f"Only {int(k_cur.get('Conversions', 0))} conversions - results may be unreliable",
            "affected_metrics": ["CVR", "CPA"]
        })
    
    # CTR up but CVR down (quality issue)
    ctr_change = ((k_cur.get('CTR', 0) - k_prev.get('CTR', 0)) / k_prev.get('CTR', 1) * 100) if k_prev.get('CTR', 0) > 0 else 0
    cvr_change = ((k_cur.get('CVR', 0) - k_prev.get('CVR', 0)) / k_prev.get('CVR', 1) * 100) if k_prev.get('CVR', 0) > 0 else 0
    
    if ctr_change > 10 and cvr_change < -10:
        warnings.append({
            "type": "anomaly",
            "severity": "high",
            "message": "CTR increased but conversion rate dropped - check ad-to-landing page alignment",
            "affected_metrics": ["CTR", "CVR"]
        })
    
    return warnings
```

### 4. Metric Definitions (from `benchbot_format.py`)

```python
METRIC_DEFINITIONS = {
    "Spend": "Total advertising spend",
    "Impressions": "Number of times ads were shown",
    "Clicks": "Number of clicks on ads",
    "Leads": "Number of leads generated",
    "Conversions": "Number of conversions/sales",
    "CTR": "Click-Through Rate (Clicks ÷ Impressions)",
    "CVR": "Conversion Rate (Conversions ÷ Clicks)",
    "CPL": "Cost Per Lead (Spend ÷ Leads)",
    "CPA": "Cost Per Acquisition (Spend ÷ Conversions)",
    "CPC": "Cost Per Click (Spend ÷ Clicks)",  # NEW
    "CPM": "Cost Per Mille/Thousand Impressions (Spend ÷ Impressions × 1000)"  # NEW
}
```

### 5. GPT Prompt Template (from `benchbot_api.py`)

```python
def ai_prompt_for(client, period_label, k_cur, k_prev):
    spend_delta = ((k_cur['Spend'] - k_prev['Spend']) / k_prev['Spend'] * 100) if k_prev['Spend'] > 0 else 0
    lead_delta = ((k_cur['Leads'] - k_prev['Leads']) / k_prev['Leads'] * 100) if k_prev['Leads'] > 0 else 0
    
    return f"""
Analyze {client} marketing performance ({period_label}).

METRICS:
Spend: ${k_cur['Spend']:,.0f} ({spend_delta:+.1f}% vs ${k_prev['Spend']:,.0f})
Leads: {k_cur['Leads']:.0f} ({lead_delta:+.1f}% vs {k_prev['Leads']:.0f})
CTR: {k_cur['CTR']*100:.2f}% (vs {k_prev['CTR']*100:.2f}%)
CVR: {k_cur['CVR']*100:.2f}% (vs {k_prev['CVR']*100:.2f}%)
CPL: ${k_cur['CPL']:.2f} (vs ${k_prev['CPL']:.2f})

Return ONLY this JSON structure:
{{
  "executive_summary": {{
    "what_happened": ["2-3 key metric changes"],
    "efficiency": "1-2 sentences on efficiency metrics",
    "interpretation": "1 paragraph on performance tradeoffs"
  }},
  "recommendations": [
    {{"horizon": "immediate", "title": "...", "actions": ["..."], "success_metric": "..."}},
    {{"horizon": "short_term", "title": "...", "actions": ["..."], "success_metric": "..."}},
    {{"horizon": "mid_term", "title": "...", "actions": ["..."], "success_metric": "..."}}
  ],
  "monitoring_plan": {{
    "metrics": ["Spend", "CPL", "CTR", "CVR"],
    "alerts": ["CPL rises >20%", "CVR drops >25%"]
  }}
}}

Focus on actionable B2B insights. Be concise.
"""
```

### 6. Data Schema (TypeScript interfaces to create)

```typescript
interface MetricDelta {
  label: string;
  current: number;
  previous: number;
  pct_change?: number;
  definition?: string;
  confidence?: 'high' | 'medium' | 'low';
  trend_direction?: 'up' | 'down' | 'flat';
}

interface DataWarning {
  type: 'low_sample' | 'anomaly' | 'tracking_issue';
  severity: 'high' | 'medium' | 'low';
  message: string;
  affected_metrics?: string[];
}

interface SpendChangeReason {
  reason: string;
  likelihood: 'confirmed' | 'likely' | 'possible';
  details?: string;
}

interface ClientReport {
  client_name: string;
  period_label: string;
  period_dates: {
    current: string;
    previous: string;
  };
  timezone: string;
  data_freshness: string;
  high_level: MetricDelta[];
  interpretation: string;
  spend_change_analysis: SpendChangeReason[];
  data_warnings: DataWarning[];
  analyst_notes?: string;
}
```

## Key Features to Preserve

1. **CPC and CPM metrics** in KPI calculations
2. **Metric definitions** with tooltips  
3. **Confidence levels** based on sample size
4. **Spend change analysis** with likely causes
5. **Anomaly detection** system
6. **Period dates and timestamps**
7. **Color coding** with accessibility
8. **Data quality warnings**
9. **Analyst notes** functionality
10. **Professional PDF generation**
11. **Interactive charts**

## Migration Priority

1. Move KPI calculations to frontend utility functions
2. Implement GPT-4o-mini integration in Next.js API route
3. Create React components for enhanced UI features
4. Add client-side chart generation
5. Implement browser-based PDF generation
6. Add CSV export functionality