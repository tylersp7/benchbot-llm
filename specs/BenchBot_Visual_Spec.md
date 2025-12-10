# **PDF Parity Visual Enhancement Spec — BenchBot Reports**

**Owner:** Tyler Sparks  
 **Date:** 2025-10-11  
 **Status:** Draft for Codex Implementation  
 **Scope:** Redesign the BenchBot downloaded PDF report to visually and structurally match the web version, eliminate encoding artifacts, and improve clarity, layout, and branding consistency.

---

## **1\) Objectives**

* **Clarity:** Replace unreadable symbols and improve text hierarchy.

* **Visual parity:** Make the PDF mirror the web report’s structure, colors, typography, and content order.

* **Brand alignment:** Use BenchBot’s brand colors and spacing derived from Tailwind theme tokens.

* **Content completeness:** Ensure all web content (KPIs, Confidence, Forecasting, Insights, Recommendations) appears in full.

* **Accessibility:** Use Unicode-safe fonts and meaningful icons.

---

## **2\) Current Problems**

1. **Encoding errors** — random glyphs like “Ø=ÝR” appear due to limited font support.  
    → Root cause: jsPDF’s default Helvetica subset missing Unicode glyphs.

2. **Flat layout** — monospaced text, no hierarchy or alignment.

3. **Unclear icons/symbols** — pseudo arrows (↑ ↓) and Greek-like symbols don’t render.

4. **Truncated or compressed forecasting sections** — too dense for reading.

5. **Visual drift** — no color coding, spacing, or proper section separation.

6. **Charts missing** — numeric tables only; loses key visual storytelling.

---

## **3\) Visual & Structural Alignment Plan**

### **3.1 Layout Hierarchy**

| Web Section | PDF Structure | Notes |
| ----- | ----- | ----- |
| **Header** | Brand banner with logo, report title, and date | Background color: Indigo-600 (rgb(79,70,229)) |
| **Key Metrics (KPIs)** | Color-coded table with metric, current/previous/change/trend | Add icons ↑ ↓ → and green/red/gray coloring |
| **Key Insights** | Blue info callout block | Include emoji or icon (💡 or 📊) and light blue background |
| **Recommendations** | Numbered list with confidence badge | Mirror web layout: confidence, why, and action list |
| **Forecasting Insights** | Split into four sub-blocks: Overview, Drivers, Forecast Table, Monitoring Plan | Each with clear subheadings |
| **Confidence Summary** | Table \+ mini chart (optional) | Factors: Volume, Stability, Recency, etc. |
| **Analyst Notes & Methodology** | Gray callout with smaller text | Use subtle background fill (gray-50) |

### **3.2 Typography & Spacing**

* **Font:** Noto Sans (full Unicode, matches Tailwind’s Inter fallback).

* **Font sizes:** H1=24pt, H2=16pt, H3=13pt, body=11pt, small=10pt.

* **Line height:** 1.3× for paragraphs, 1.1× for tables.

* **Section spacing:** 8pt margin above/below, 12pt between sections.

### **3.3 Colors**

| Element | Color (RGB) | Tailwind Equivalent |
| ----- | ----- | ----- |
| Header band | 79,70,229 | indigo-600 |
| Text | 31,41,55 | gray-900 |
| Muted | 107,114,128 | gray-500 |
| Good | 16,185,129 | green-500 |
| Bad | 239,68,68 | red-500 |
| Info | 59,130,246 | blue-500 |
| Background | 249,250,251 | gray-50 |
| Divider | 209,213,219 | gray-300 |

### **3.4 Icons & Symbols**

* Use **Unicode**: ↑ ↓ → ✓ ⚠️ 💡 📈 📉 📊 📄 🔮.

* Embed via text or small inline images if jsPDF’s font lacks them.

---

## **4\) Technical Implementation**

### **4.1 Font & Encoding**

import { jsPDF } from 'jspdf';

import { readFileSync } from 'fs';

const font \= readFileSync('NotoSans-Regular.ttf', 'base64');

jsPDF.API.events.push(\['addFonts', function() {

  this.addFileToVFS('NotoSans-Regular.ttf', font);

  this.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');

}\]);

const doc \= new jsPDF();

doc.setFont('NotoSans', 'normal');

### **4.2 Section Builders**

* **Header Banner:** Branded band with white text for client name/date.

**Metric Table:**

 drawKpiRow(doc, metric, current, prev, change, trend) {

  const color \= change \> 0 ? COLORS.good : change \< 0 ? COLORS.bad : COLORS.muted;

  doc.setTextColor(...color);

  doc.text(\`${trendSymbol(change)} ${metric}: ${current}\`, x, y);

}

*   
* **Callout Blocks:** Background fill \+ emoji title (💡 Key Insights, 📊 Recommendations).

* **Forecast Blocks:** Use subheadings, table of P10/P50/P90, and a small caption (“based on 28-day forecast”).

### **4.3 Chart Embedding**

In the frontend, export chart components (e.g., from `ClientCharts.tsx`) to base64:

 const img \= chartRef.toDataURL('image/png');

1.   
2. Pass the base64 image to the API payload.

In the PDF builder:

 doc.addImage(img, 'PNG', 20, y, 170, 60);

3. 

---

## **5\) Content Consistency Rules**

* Ensure the **same order and headings** as the website.

* Never truncate or merge separate sections (e.g., Key Insights ≠ Recommendations).

* Always include Forecasting sub-blocks; if data missing, print “No data available”.

* Reuse **shared DTO v2** and **tokens.ts** for values, colors, and fonts.

---

## **6\) Example Visual Flow (per page)**

**Page 1:** Header → KPIs → Key Insights  
 **Page 2:** Forecasting Overview → Drivers & Change Points  
 **Page 3:** Forecast Table → Monitoring Plan → Recommendations  
 **Page 4:** Confidence Summary → Analyst Notes → Footer

---

## **7\) QA Checklist**

| Check | Pass Criteria |
| ----- | ----- |
| **No encoding issues** | All text and emojis render correctly (Noto Sans) |
| **Matching section order** | PDF sections match the site’s layout |
| **Readable hierarchy** | Proper headings, spacing, and color contrast |
| **No weird symbols** | No unrecognized glyphs or placeholders |
| **Charts visible** | Base64 charts render cleanly in forecast and trend sections |
| **Forecast fully shown** | All 4 forecast blocks visible, no truncation |
| **Confidence clear** | Factors \+ score \+ badge displayed |

---

## **8\) Deployment Plan**

1. Add NotoSans font file to assets and register with jsPDF.

2. Create `pdfSectionBuilders.ts` with header, table, callout, and chart helpers.

3. Use Tailwind-derived `tokens.ts` for all colors and fonts.

4. Integrate base64 chart support from web.

5. Validate against website layout (use screenshots for reference).

6. QA test: generate Acme sample, compare side-by-side with BenchBot web report.

---

## **9\) Result**

✅ Clean, human-readable PDF — identical in structure to website.  
 ✅ Brand-aligned typography and color palette.  
 ✅ Unicode-safe, no weird symbols.  
 ✅ Charts and Forecasting insights appear in full clarity.  
 ✅ Fully automated, consistent output for all clients.

---

## **10\) Layout Mockup Diagrams (Wireframe References)**

The following ASCII-style diagrams illustrate page layout structure, spacing, and hierarchy for Codex reference. Each rectangle or indentation represents a visual grouping.

### **10.1 Page 1 — Overview & KPIs**

\+------------------------------------------------------------+

| HEADER BAND (Indigo 600\)                                   |

|  BenchBot Report for Acme Inc.             Oct 11, 2025     |

\+------------------------------------------------------------+

| \[Section Title\] Key Performance Metrics                    |

|  ┌──────────────────────────────────────────────────────┐  |

|  | Metric | Current | Prev | Δ% | Trend | Confidence |  |  |

|  | Spend  | 3150.25 |2810 |+12%|  ↑   | Moderate   |  |  |

|  | Leads  | 242     |205  |+18%|  ↑   | High       |  |  |

|  └──────────────────────────────────────────────────────┘  |

|                                                            |

| \[Section Title\] Key Insights 💡                            |

|  ┌──────────────────────────────────────────────────────┐  |

|  | 💡  Spend efficiency improved due to refined target. |  |

|  | 📈  CTR steady; conversions rising \+12%.             |  |

|  └──────────────────────────────────────────────────────┘  |

\+------------------------------------------------------------+

### **10.2 Page 2 — Forecasting Insights**

\+------------------------------------------------------------+

| \[Section Title\] Forecasting Insights 🔮                    |

|                                                            |

| \[Subsection\] Overview & Range                              |

|  • Median (P50) leads expected 24–26/day                   |

|  • Downside risk (P10): 19–21/day; Upside (P90): 30–32/day |

|                                                            |

| \[Subsection\] Drivers & Change Points                       |

|  • Change detected Sep 15 — new creative launch             |

|  • 2 anomalies excluded (residual \> 3×MAD)                 |

|                                                            |

| \[Subsection\] Forecast Table                                |

|  ┌──────────────────────────────┐                          |

|  | Date | P10 | P50 | P90 | Note |                         |

|  | 10/12| 19  | 25  | 31  |      |                         |

|  | 10/13| 20  | 25  | 31  |      |                         |

|  └──────────────────────────────┘                          |

|                                                            |

| \[Subsection\] Monitoring Plan                               |

|  • Alert if CVR drops \>25% WoW                             |

|  • Alert if daily leads fall below P10 for 2 days          |

\+------------------------------------------------------------+

### **10.3 Page 3 — Recommendations & Confidence Summary**

\+------------------------------------------------------------+

| \[Section Title\] Strategic Recommendations 📊               |

|  1️⃣ Increase Campaign A budget \+10%                        |

|     \- Raise daily cap by $150                              |

|     \- Maintain current bids                                |

|     \- Monitor CPL daily                                    |

|     Confidence: High (87%)                                 |

|     Evidence: 3-week lead streak \+ forecast alignment       |

|                                                            |

|  2️⃣ Landing Page Optimization                              |

|     \- Implement CDN, compress images                       |

|     \- Target CVR \+10% over 21 days                         |

\+------------------------------------------------------------+

| \[Section Title\] Confidence Summary                         |

|  ┌───────────────────────────┐                             |

|  | Factor          | Score  |                             |

|  | Volume          | 0.90   |                             |

|  | Stability       | 0.76   |                             |

|  | Recency         | 0.68   |                             |

|  | Anomalies       | 0.00   |                             |

|  | Backtest Qual.  | 0.83   |                             |

|  | Forecast Agree. | 0.79   |                             |

|  └───────────────────────────┘                             |

\+------------------------------------------------------------+

### **10.4 Page 4 — Analyst Notes & Footer**

\+------------------------------------------------------------+

| \[Section Title\] Analyst Notes 🧾                           |

|  \- CVR smoothed using Bayesian α=1, β=20                   |

|  \- Winsorized p1–p99 to limit outliers                     |

|  \- Forecast model: ETS additive trend                      |

|                                                            |

| \[Section Title\] Methodology Snapshot                       |

|  • CVR \= conversions / clicks                              |

|  • CTR \= clicks / impressions                              |

|  • Forecast uses 28-day horizon, sMAPE 0.14                |

|                                                            |

| Footer (gray text):                                        |

|  BenchBot Performance Report · rpt\_1728662400\_XYZ · Page 4/4 |

\+------------------------------------------------------------+

---

## **11\) Visual Reference Key**

* **Header band:** Full-width indigo bar with white text.

* **Section titles:** H2 16pt, bold, top spacing 10pt.

* **Subsection titles:** H3 13pt, medium gray.

* **Tables:** Light gray borders, alternating row shading.

* **Bullets:** Unicode symbols (•, ✓, ⚠️) — no custom glyphs.

* **Callout boxes:** Rounded corners, light background fills (blue for info, gray for neutral).

* **Page footer:** Consistent placement, gray-500 text.

---

## **12\) Output Consistency Tests**

* Run a layout QA pass comparing generated PDF against these wireframes for element order, spacing, and section completeness.

* Include pixel comparison screenshots (web vs PDF) for the first release.

---

## **13\) Deliverables for Codex**

* Implement layout engine per these mockups.

* Use consistent coordinates and spacing values in `pdfSectionBuilders.ts`.

* Validate on Acme and two other clients for consistent fit.

Excellent — I’ve added full **layout mockup diagrams and wireframe references** for each page of the redesigned PDF, showing section order, spacing, and hierarchy (Header, KPIs, Forecasting, Recommendations, Confidence, Notes).

These visual guides include alignment boxes, bullet structure, and color cues so Codex can directly implement the layout engine to match the BenchBot web report.

Would you like me to create a matching **color and typography style sheet** (visual style guide) next for QA and designer reference?

