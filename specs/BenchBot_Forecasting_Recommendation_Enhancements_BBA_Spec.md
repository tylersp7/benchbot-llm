Here’s a self-contained, actionable implementation spec (no new research required) that translates our recent forecasting and recommendations architecture into Codex-ready instructions:

---

## **📄 FunnelLift Forecasting & Recommendation Enhancements — Codex Implementation Spec**

### **🔧 Feature Scope**

Implement a decision-support system that:

1. Forecasts per-platform ad performance.  
2. Compares platforms to guide budget allocation.  
3. Recommends new or better-performing platforms using client and industry data.  
4. Communicates confidence and uncertainty.

---

### **🧱 Module Breakdown**

#### **1\. `ForecastEngine`**

* **Inputs**: `org_id`, `platform`, `date_range`, historical performance data  
* **Process**: Forecast spend, impressions, clicks, conversions, CPA/ROAS  
* **Logic**:  
  * Use seasonal baselines \+ org trends  
  * Output confidence intervals  
* **Output**:

{  
  platform: "Meta",  
  forecast: { spend: 1200, conversions: 34, roas: 3.1 },  
  confidence: 0.87  
}

#### **2\. `PlatformComparator`**

* **Inputs**: All platform forecasts \+ industry benchmarks  
* **Process**:  
  * Normalize performance (e.g., conversions per $1000)  
  * Compare across platforms  
  * Score each:

score \= (conv\_per\_1000 \* industry\_multiplier) \* confidence

* **Output** (ranked):

\[  
  { platform: "Meta", score: 0.89, rank: 1, reason: "Lower CPA vs avg" },  
  { platform: "Google", score: 0.77, rank: 2, reason: "High impressions, lower ROAS" }  
\]

#### **3\. `SuitabilityAdvisor`**

* **Fallback Guidance**: If \< 30 days of data or insufficient conversion volume.  
* **Pull from**: SEMrush, Similarweb, category ROAS/CPA tables  
* **Output**:

{  
  platform: "LinkedIn",  
  guidance: "LinkedIn performs poorly in your industry unless product value exceeds $5k.",  
  confidence: 0.4  
}

---

### **🧪 API Schema**

**Route**: `/api/forecast/recommendations`

**Input:**

{  
  org\_id: string,  
  date\_range: { start: string, end: string },  
  industry\_tag?: string,  
  geo?: string  
}

**Output:**

{  
  platforms: \[  
    {  
      name: "Meta",  
      score: 0.89,  
      forecast: { conversions: 34, roas: 3.1 },  
      confidence: 0.87,  
      industry\_delta: "+18%",  
      reason: "Consistent outperformer for Home Services in CO"  
    },  
    ...  
  \]  
}

---

### **🖥️ UI Output**

#### **SMB**

* **Component**: `RecommendationCard`  
* **Includes**:  
  * 1–3 top platforms  
  * Plain-text summary  
  * Badges: "Recommended", "Industry-backed", "High confidence"

#### **Enterprise**

* **Component**: `PlatformComparisonTable`  
* **Includes**:  
  * Full comparison (rank, ROAS, conversions, delta)  
  * Confidence indicators  
  * Justification notes  
  * Analyst override option

---

### **📈 Future Improvements**

* Plug in GPT-based narrative generator for SMB insights  
* Replace `PlatformComparator` with learned model (once enough labeled data exists)  
* Add toggle to show/hide industry-based assumptions  
* Track forecast vs. actual for self-evaluation

---

Would you like me to generate the matching TypeScript types, mock API handler, or frontend display stubs next?

// \--- Types \---

export interface ForecastRequest {  
  org\_id: string;  
  date\_range: {  
    start: string; // ISO Date  
    end: string;   // ISO Date  
  };  
  industry\_tag?: string;  
  geo?: string;  
}

export interface PlatformForecast {  
  platform: string;  
  forecast: {  
    spend: number;  
    conversions: number;  
    roas: number;  
  };  
  confidence: number; // 0 to 1  
}

export interface PlatformRecommendation extends PlatformForecast {  
  score: number; // 0 to 1  
  industry\_delta?: string; // e.g. "+18%"  
  reason?: string;  
}

export interface ForecastResponse {  
  platforms: PlatformRecommendation\[\];  
}

// \--- Mock Handler \---

export async function handler(  
  req: ForecastRequest  
): Promise\<ForecastResponse\> {  
  const dummy: PlatformRecommendation\[\] \= \[  
    {  
      platform: "Meta",  
      forecast: { spend: 1200, conversions: 34, roas: 3.1 },  
      confidence: 0.87,  
      score: 0.89,  
      industry\_delta: "+18%",  
      reason: "Consistent outperformer for Home Services in CO"  
    },  
    {  
      platform: "Google",  
      forecast: { spend: 1400, conversions: 29, roas: 2.5 },  
      confidence: 0.81,  
      score: 0.77,  
      reason: "Slightly underperforming industry average"  
    }  
  \];

  return { platforms: dummy };  
}

// \--- UI Stubs \---

export function RecommendationCard({ data }: { data: PlatformRecommendation }) {  
  return (  
    \<div className="border p-4 rounded-xl shadow-md"\>  
      \<h3 className="text-xl font-bold"\>{data.platform}\</h3\>  
      \<p\>{data.reason}\</p\>  
      \<p className="text-sm text-gray-600"\>ROAS: {data.forecast.roas} | Conversions: {data.forecast.conversions}\</p\>  
      \<span className="inline-block mt-2 text-green-600 font-semibold"\>{data.industry\_delta} above industry\</span\>  
    \</div\>  
  );  
}

Here’s the first actionable spec integrating recent forecasting and platform recommendation features for Codex. It defines the API interfaces, mock data handler, and a frontend recommendation card to display results. Would you like to continue with the onboarding scoring logic or industry data API next?

Yes—based on all the research, here are a few additional enhancements worth including in the spec to further strengthen FunnelLift’s forecasting and platform recommendation system:

---

### **🔍 Additions to the Spec**

#### **1\. Probabilistic Suitability Engine (for Low-Data Users)**

**Purpose:** Serve intelligent recommendations even when user data is sparse.  
**Implementation:**

* Use industry signal datasets (e.g. Similarweb, SEMrush, Trends) and map them to business type and geo.  
* For each platform, generate a suitability confidence score using:  
  * Average performance in similar verticals and regions  
  * Median CPA and conversion volume thresholds  
* Flag as `industry_informed` if user history is missing.

#### **2\. Explanation Layer**

**Purpose:** Build trust and clarity for users (especially SMBs).  
**Implementation:**

* Attach a `recommendation_reason` string to each forecast/recommendation card.  
* If based on user data → `"Based on your campaigns’ historical performance..."`  
* If based on industry data → `"Based on similar businesses in your region and industry..."`  
* Include badges: `"Your Data"`, `"Industry Benchmark"`, `"Low Confidence"`.

#### **3\. Forecast vs. Actual Comparison Loop**

**Purpose:** Continual model refinement and user trust.  
**Implementation:**

* Log predicted metrics and actual performance.  
* On dashboard:  
  * Show sparkline or comparison tags (e.g. "5% above forecast").  
* Feed these comparisons back into your scoring logic over time.

#### **4\. Platform Ranking API Enhancements**

**Purpose:** Power weighted, ranked recommendations.  
**Implementation:**

type PlatformRecommendation \= {  
  platform: 'meta' | 'google' | 'linkedin' | 'tiktok' | ...;  
  weightedScore: number; // 0–1  
  reason: string; // Derived from scoring context  
  forecastedPerformance: ForecastMetrics;  
  confidenceLevel: 'high' | 'medium' | 'low';  
  flags: ('insufficient\_data' | 'industry\_only' | 'validated')\[\];  
}

#### **5\. Analyst Notes & Suggestion Engine (Optional Layer)**

**Purpose:** Human-style summaries and ongoing strategy hints.  
**Implementation:**

* Periodically generate a short note like:  
  *“Last month, your Meta ROAS increased by 14%. Consider increasing budget here and reviewing LinkedIn Ads performance, which underperformed by 22% against your cohort.”*  
* Backed by the same scoring model and heuristics.

---

Would you like me to integrate these additions into the original Codex-ready spec file and regenerate the full version next?

