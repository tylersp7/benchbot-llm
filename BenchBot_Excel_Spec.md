# **BenchBot Excel Export Spec (Cleaned)**

## **1\) Objectives & Scope**

* Provide a clear, single Excel export with multiple sheets instead of multiple CSVs.  
* Maintain parity with the CSV export but improve readability and usability.  
* Include color-coded KPIs, confidence scoring visuals, and accessible layouts.  
* Keep the CSV ZIP endpoint as a fallback option.

---

## **2\) Sheets & Formatting Rules**

### **Sheet Order**

1. Report Meta  
2. KPIs  
3. Forecasts  
4. Recommendations  
5. Quality & Methodology

### **Formatting**

* **Header Row:** bold, frozen, with auto-filter.  
* **Column Widths:** preset for readability.  
* **Number Formats:**  
  * Currency: `$#,##0.00`  
  * Integer: `#,##0`  
  * Percent: `0.00%`  
  * General Decimal: `0.00`  
* **Blank Values:** leave cells empty (no "N/A").  
* **Key Columns:** include `report_id` on all sheets.  
* **Text Wrapping:** enabled for multi-line text.

---

## **3\) Builder Code (DTO → XLSX)**

* Implemented with `exceljs`.  
* Builds workbook directly from `ClientReportV2` DTO.  
* Exports as `{client_slug}_{YYYY-MM-DD}_BenchBot_Report.xlsx`.  
* Each sheet follows the CSV schema but preserves types and formatting.  
* CSV ZIP export remains for pipelines.

**Primary Endpoint:** `/api/generate-report-xlsx`

// Simplified route

const report \= await getReportV2FromUploadOrCache(req);

const buf \= await buildXlsx(report);

res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

res.setHeader('Content-Disposition', \`attachment; filename="${filename}"\`);

res.send(buf);

---

## **4\) Styling Helpers**

### **4.1 KPI Arrows & Zebra**

Adds readable arrows (↑ ↓ →) and banded row fills.

styleKpiSheet(workbook, {

  sheetName: 'KPIs',

  deltaPctColTitle: 'change\_fraction',

  arrowColTitle: 'Δ (arrow)'

});

* Up \= green; Down \= red; Flat \= gray.  
* Alternating gray-50 background rows.

### **4.2 Row Accents & Low Confidence Highlight**

Adds left-border tint and soft yellow highlight for Low confidence rows.

accentKpiRows(workbook, {

  sheetName: 'KPIs',

  deltaColHeader: 'change\_fraction',

  trendColHeader: 'trend',

  confidenceLevelHeader: 'confidence\_level',

  lowConfidenceLabel: 'Low'

});

* Left border color: green for ↑, red for ↓, gray for →.  
* Entire row highlights soft yellow for Low confidence.

### **4.3 Confidence Score Gradient (New)**

Shades `confidence_score` column using a red→yellow→green gradient.

shadeConfidenceScoreCells(workbook, {

  sheetName: 'KPIs',

  scoreHeader: 'confidence\_score'

});

* 0 → red `#EF4444`, 50 → yellow `#F59E0B`, 100 → green `#10B981`.  
* Text auto-contrasts black/white.  
* Works in Excel and Google Sheets.

### **4.4 Legends (Optional)**

Adds an explanatory box in `Report Meta`.

addLegend(metaSheet);

addLowConfidenceLegend(metaSheet);

* Explains arrow colors, confidence highlights, and scoring gradient.

---

## **5\) API Route & Filenames**

### **Primary**

* `POST /api/generate-report-xlsx` → returns `.xlsx`

### **Fallback**

* `POST /api/generate-report-csv` → returns `.zip`

### **Filenames**

* Excel: `{client_slug}_{YYYY-MM-DD}_BenchBot_Report.xlsx`  
* CSV: `{client_slug}_{YYYY-MM-DD}_BenchBot_Report.zip`

---

## **6\) QA Checklist & Test Plan**

**Functionality**

* Excel builds cleanly from DTO.  
* All numeric columns retain numeric types.  
* Filters active; headers frozen.  
* Confidence visuals (arrow, gradient, highlight) render correctly.

**Visuals**

* Δ% arrow & color match trend.  
* Low confidence rows are yellow.  
* Confidence\_score gradient moves from red→yellow→green.  
* Row zebra pattern visible.

**Performance**

* Typical report builds ≤ 1s; large ≤ 5s.

**Parity**

* Data matches CSV ZIP exactly.

**Compatibility**

* Opens without warnings in Excel, Google Sheets, LibreOffice.

---

## **7\) Nice-to-haves**

* Add colored KPI row borders on hover (Excel conditional formatting).  
* Convert sheets into official Excel "Tables".  
* Add hyperlink in Report Meta to support email.  
* Include pivot-ready "Forecast Summary" sheet.  
* Support custom color themes per client.

---

**Result:** Single, accessible Excel file with visualized KPI trends, confidence metrics, and clear readability across all platforms.

All set\! Your **BenchBot\_Excel\_Spec\_Cleaned.md** is ready.

It’s now fully de-duplicated, organized by function, and includes the new **Confidence Score Gradient** helper right after the KPI accent sections. Everything is in clean, plain Markdown — ready for Codex or your internal docs.

Would you like me to create a companion **QA testing checklist** (a short, printable sheet for your team to verify each Excel build)?

