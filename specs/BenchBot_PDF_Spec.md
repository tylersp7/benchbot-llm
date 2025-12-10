# **Web ↔ PDF Parity Spec — BenchBot Reports (with Forecasting Insights Split)**

**Owner:** Tyler Sparks  
 **Date:** 2025-10-11  
 **Status:** Draft for Codex Implementation  
 **Scope:** Align website report rendering with PDF output (Vercel/Next.js). Ensure the "Forecasting Insights" section is fully visible on PDF via intelligent splitting/pagination.

---

## **1\) Objectives**

* **Visual parity:** PDF mirrors the website report structure, typography, and ordering to the extent feasible (grid → stacked layout for PDF).  
* **Forecasting readability:** Split long Forecasting Insights into logical, labeled subsections that **never truncate** on page breaks.  
* **Deterministic pagination:** Stable headers/footers, section anchors, and widow/orphan avoidance rules.  
* **Single source of truth:** One normalized **Report DTO** used by both the web and PDF builders.

---

## **2\) Current State (from code)**

* **Web API:** `generate-report.ts` produces a `ClientReport` JSON (week-over-week KPIs, warnings, AI insights, optional forecasting).  
* **JSON API variant:** `generate-report-json.ts` emits similar data for a simplified frontend.  
* **PDF API:** `generate-pdf-report.ts` uses **jsPDF** to render a single-column PDF with headings, key metrics, insights, recommendations, and notes.

Issues observed:

* Manual y-tracking; risk of text truncation across pages.  
* Forecasting content may overflow without semantic splitting or page-aware layout.  
* Style tokens (colors/sizes) are inline; hard to ensure parity with web components.

---

## **3\) Deliverables**

1. **Shared Report DTO v2** (TS types) consumed by both web and PDF.  
2. **PDF Layout Engine** helpers for: margins, fonts, colors, tables, bullets, pagination, section splitting.  
3. **Forecasting Insights Splitter** that chunks long sections into printable blocks with preserved headings and legends.  
4. **Parity Checklist** (component-to-PDF mapping) \+ **Acceptance Tests**.

---

## **4\) Report DTO v2 (Single Source of Truth)**

Extend existing `ClientReport` to guarantee PDF completeness.

export type ForecastInsightBlock \= {

  title: string;                  // e.g., "Leads Forecast (28d)"

  summary?: string;               // 1–3 sentences

  bullets?: string\[\];             // key takeaways

  table?: {                       // optional printable table

    headers: string\[\];

    rows: (string|number)\[\]\[\];    // already formatted strings preferred

    columnAlign?: ("left"|"right"|"center")\[\];

  };

  chart?: {                       // optional, if rendering sparklines later

    type: "band" | "line";

    series: Record\<string, number\[\]\>; // dates map externally

    notes?: string\[\];             // small caption(s)

  };

};

export type ClientReportV2 \= ClientReport & {

  // existing fields from generate-report.ts …

  methodology: MethodologyNote\[\];

  confidence: Record\<string, ConfidenceExplanation\>;

  forecasts?: {

    horizon\_days: number;

    dates: string\[\];              // ISO dates matching series length

    blocks: ForecastInsightBlock\[\]; // \*\*split-ready\*\* blocks per metric

  }\[\];

  pdf\_meta?: {

    brandColor?: \[number,number,number\];

    footerTagline?: string;

  };

};

**Notes**

* Move any PDF-only formatting (e.g., number formatting) into a shared util so both web and PDF present the same visual values.

---

## **5\) PDF Layout Engine (jsPDF utilities)**

Create a `pdfLayout.ts` module used by `generate-pdf-report.ts`.

### **5.1 Constants**

export const PAGE \= { width: 210, height: 297, marginX: 20, marginY: 20 };

export const COLORS \= { primary:\[79,70,229\], text:\[31,41,55\], muted:\[107,114,128\], good:\[16,185,129\], bad:\[239,68,68\] };

export const FONTS \= { h1:24, h2:16, h3:13, body:11, small:10 };

### **5.2 Flow helpers**

export function addPageIfNeeded(doc: jsPDF, y: number, needed: number): number {

  if (y \+ needed \> PAGE.height \- PAGE.marginY) { doc.addPage(); return PAGE.marginY; }

  return y;

}

export function textBlock(doc: jsPDF, text: string, x: number, y: number, width: number): { y: number } {

  const lines \= doc.splitTextToSize(text, width);

  doc.text(lines, x, y);

  return { y: y \+ lines.length \* 5 };

}

export function sectionHeader(doc: jsPDF, title: string, y: number): number {

  y \= addPageIfNeeded(doc, y, 12);

  doc.setFontSize(FONTS.h2); doc.setFont(undefined, "bold");

  doc.text(title, PAGE.marginX, y); return y \+ 8;

}

### **5.3 Tables**

* Measure column widths; wrap cell text; paginate row-by-row.  
* Repeat header row on page breaks.  
* Provide `table({ headers, rows, colAlign })` with y-return contract.

### **5.4 Bullets & Callouts**

* `bullets(list: string[])` with automatic pagination.  
* Optional colored side bar (green/red) for positive/negative notes.

### **5.5 Header/Footer**

* Branded band at top of page 1; simple header on subsequent pages.  
* Footer with tagline, report id, and page number `x / n` (compute n after doc built or using jsPDF-AutoTable hooks if adopted later).

**Note:** jsPDF is acceptable; avoid switching stack unless necessary. If we adopt `jspdf-autotable`, use it only for the metrics table to simplify wrapping/repeating headers.

---

## **6\) Forecasting Insights Splitter**

Goal: Ensure long forecasting content is **fully visible** and logically split with intact context.

### **6.1 Input → Blocks**

For each forecasted metric (e.g., Leads, Conversions):

* Create `ForecastInsightBlock[]` with the following default order:  
  1. **Overview & Range:** title, 1–2 sentence summary, bullets for P10/P50/P90 and risk commentary.  
  2. **Drivers & Change-Points:** bullets citing change-points/anomalies (if any).  
  3. **Table (Print-Friendly):** dates × p10/p50/p90 for the horizon (limit to 28 rows; if \>28, page-split automatically).  
  4. **Monitoring Plan:** bullets for thresholds/alerts.

### **6.2 Pagination Rules**

* Treat each `ForecastInsightBlock` as an atomic unit when possible.  
* If a block won’t fit, **move the entire block** to the next page.  
* Only exception: **Table rows** can split across pages with **header repetition** and a small caption: “Table continues →”.  
* Add small breadcrumb at top of continued pages: `Forecasting Insights → Leads Forecast (cont.)`.

### **6.3 Formatting**

* Titles: `h3` size (13pt); bold.  
* Summary: body text; 85–90% width to leave margin for bullets.  
* Bullets: 1–2 lines each; wrap; spacing \= 5pt.  
* Tables: monospace-like alignment for numeric columns (right-aligned).  
* Captions: small text under tables/charts.

---

## **7\) Component → PDF Mapping (Parity Checklist)**

| Web Component | PDF Section | Notes |
| ----- | ----- | ----- |
| Header client name/date | Page 1 header band | Brand color background; white title text |
| KPI Cards (grid) | Key Performance Metrics table | Same metric order; include Current/Previous/Change/Trend icon |
| Key Insights (bullets) | Key Insights | Use bullets; preserve order |
| Recommendations | Recommendations | Add confidence badge and “Why” bullets if available |
| Analyst Notes | Analyst Notes | Single text block |
| Forecasting Insights (tabs/accordion on web) | Forecasting Insights (split blocks) | One block per subsection with pagination rules |
| Data Warnings/Anomalies | Data Quality Warnings | Red callout sidebar |
| Confidence Engine panel | Confidence Summary | Score \+ factor breakdown table |

---

## **8\) Implementation Plan (Codex Tasks)**

1. **Introduce DTO v2** and adapters: `adaptToV2(report: ClientReport): ClientReportV2`.  
2. **Add `pdfLayout.ts`** with helpers (margins, headers/footers, textBlock, table, bullets, pagination).  
3. **Refactor `generate-pdf-report.ts`** to use layout engine and DTO v2.  
4. **Build `splitForecasting(reportV2)`**: converts current forecast payloads into `ForecastInsightBlock[]` with default ordering and formatted tables.  
5. **Parity mapping**: Ensure metric ordering and labels mirror web constants; centralize formatters.  
6. **QA hooks**: add `?debug=grid` flag to draw layout boxes and page boundaries for test PDFs.  
7. **Return filename \+ base64** unchanged for drop-in compatibility.

---

## **9\) Acceptance Criteria**

* **No truncation:** No text or tables cut off at page boundaries; tables repeat headers on continuation pages.  
* **Forecasting completeness:** Overview, drivers/change-points, table, and monitoring plan appear; if any absent, section title still renders with “No data available”.  
* **Parity:** Metrics order, labels, and values match web (tolerate minor rounding diffs only if shared formatter used).  
* **Branding:** Colors and typography consistent with design tokens.  
* **Deterministic pagination:** Given the same DTO input, PDFs are identical (byte-equivalent except for generation timestamp).

---

## **10\) Testing**

* **Snapshot tests:** Golden PDFs for 3 fixtures (short, medium, long forecasts).  
* **Overflow tests:** Insights with long bullets, long client names, and large tables (\>28 rows).  
* **Edge tests:** Missing sections (no forecasts, no recommendations); internationalized number/date formats.  
* **Manual checks:** Use `?debug=grid` to verify page breaks; review widow/orphan behavior.

---

## **11\) Example: Forecasting Blocks (DTO payload)**

{

  "forecasts": \[

    {

      "horizon\_days": 28,

      "dates": \["2025-10-12", "2025-10-13", "2025-10-14"\],

      "blocks": \[

        {

          "title": "Leads Forecast (28d)",

          "summary": "Median (P50) leads expected 24–26/day; downside risk to 19–21/day; upside to 30–32/day.",

          "bullets": \[

            "P10/P50/P90: 19 / 25 / 31 (avg)",

            "Stable trend; backtest sMAPE 0.14; coverage 0.88"

          \]

        },

        {

          "title": "Drivers & Change-Points",

          "bullets": \[

            "Change-point detected on Sep 15 (new creative)",

            "2 anomalies excluded (residual \> 3×MAD)"

          \]

        },

        {

          "title": "Forecast Table",

          "table": {

            "headers": \["Date", "P10", "P50", "P90"\],

            "rows": \[\["2025-10-12", 21, 26, 32\], \["2025-10-13", 20, 25, 31\]\]

          }

        },

        {

          "title": "Monitoring Plan",

          "bullets": \[

            "Alert if CVR drops \>25% week-over-week",

            "Alert if daily leads fall below P10 for 2 days"

          \]

        }

      \]

    }

  \]

}

---

## **12\) Rollout**

* **Phase A:** Implement layout engine and DTO v2; convert metrics/insights/recommendations; baseline parity.  
* **Phase B:** Add Forecasting Insights Splitter and tables with header-repeat; add Confidence Summary.  
* **Phase C:** Visual polish (icons, trend arrows, page numbers), i18n formatting, and snapshot suite.

---

## **13\) Notes for Codex**

* Keep `jsPDF` for now (no headless browser). If we hit limitations, propose `pdf-lib` or `Puppeteer print-to-PDF` with SSR HTML using the same React components.  
* Centralize number/date formatters in a shared module used by both web and PDF to ensure parity.  
* Preserve current API response (`success`, `pdf`, `filename`), adding new fields behind feature flags if needed.

---

## **14\) Brand tokens & labeling (BenchBot current)**

**Source:** Derived from your uploaded `sample-pdf.ts` and `generate-pdf-report.ts`.

### **14.1 Design tokens (PDF)**

* **Primary (brand) color:** `rgb(79, 70, 229)` (Indigo-600) — used for page-1 header band and section accents.  
* **Text (body):** `rgb(31, 41, 55)` (\~Gray-900)  
* **Muted/labels:** `rgb(107, 114, 128)` (\~Gray-500)  
* **Positive (good):** `rgb(16, 185, 129)` (Green-500) — used for positive deltas and up arrows.  
* **Negative (bad):** `rgb(239, 68, 68)` (Red-500) — used for negative deltas and down arrows.

**Spec note for Codex:** Keep these as constants in `pdfLayout.ts` (already listed under COLORS in §5.1). Ensure the same tokens are consumed in the web theme (Tailwind variables or CSS custom properties) so parity holds.

### **14.2 Font scale (PDF)**

* **H1:** 24pt (report title)  
* **H2:** 16pt (section headers: “Key Performance Metrics”, “Forecasting Insights”, “Strategic Recommendations”, etc.)  
* **H3:** 13pt (subsection headers inside Forecasting blocks)  
* **Body:** 11pt (paragraphs, bullets)  
* **Small:** 10pt (captions, footer, table headers if dense)

### **14.3 Metric labels & order (match website)**

Order and names to use consistently in **KPI table** on PDF:

1. **Spend** (currency)  
2. **Impressions**  
3. **Clicks**  
4. **Leads**  
5. **Conversions**  
6. **CTR** (Clicks ÷ Impressions)  
7. **CVR** (Conversions ÷ Clicks)  
8. **CPC** (Spend ÷ Clicks)  
9. **CPL** (Spend ÷ Leads)  
10. **CPM** (Spend ÷ (Impressions/1000))

Columns per metric row:

* **Current** | **Previous** | **Change** (signed % with green/red color) | **Trend** (↑/↓/→)

Use the **shared formatter** module for number, percent, and currency formatting so values match the web UI exactly.

### **14.4 Section titles (canonical)**

* **Key Performance Metrics** (not “Key Metrics”)  
* **Key Insights**  
* **Strategic Recommendations**  
* **Analyst Notes**  
* **Forecasting Insights** (split into blocks per §6)  
* **Data Quality Warnings**  
* **Confidence Summary**

---

## **15\) Filename & identifiers (parity)**

* **Filename pattern:** `${client_slug}_${YYYY-MM-DD}_BenchBot_Report.pdf`  
  * Example: `acme-inc_2025-10-11_BenchBot_Report.pdf`  
* **Header title (page 1):** `${Client Name} — ${Month D, YYYY}`  
  * Example in current sample: “Acme Testing — December 15, 2024”  
* **Footer (all pages):** `${footerTagline || "BenchBot Performance Report"} · ${report_id} · Page X / N`  
* **Report ID:** Stable, derived from dataset hash or timestamp (existing pattern: `rpt_<epoch>_<suffix>`). Return `report_id` in the API response and render in footer.

**Acceptance check:** Given the same DTO, the generated **filename**, **header title**, and **footer** are deterministic and match across web download and email attachment flows.

---

## **16\) Web Theme Integration (Tailwind & CSS)**

**Goal:** Ensure exact visual parity between web and PDF by aligning tokens, typography, and component styles.

### **16.1 Tailwind setup (scope)**

* Tailwind scans `./pages/**/*.{ts,tsx}` and `./components/**/*.{ts,tsx}` for classes; no custom theme extensions declared yet. Keep parity by centralizing any future color/spacing/token additions in `tailwind.config.js` and mirroring them in `pdfLayout.ts` COLOR/FONT constants.  
* Add `./app/**/*.{ts,tsx}` (if using App Router) and `./features/**/*.{ts,tsx}` to `content` to avoid purge mismatches as we add new components for report parity.

### **16.2 CSS tokens to mirror in PDF**

* **Body base:** Web uses `bg-gray-50` and `text-gray-900` for the default surface and copy; mirror these as PDF background (white) with text color `[31,41,55]`.  
* **Prose tables:** Web applies a bordered, zebra-striped table with `bg-white` base, `border-gray-300`, `th` with `bg-gray-100`, even rows `bg-gray-50`. Replicate this in the PDF table renderer: bordered grid, header band with muted fill, alternating row background.  
* **Headings:** `.prose h3` uses `text-lg` \+ `font-semibold` \+ `text-gray-800`; map to PDF `H3=13pt`, medium-dark gray.  
* **Callouts:** “Success Metric” paragraphs render with left border `border-blue-400` and `bg-blue-50`; include a left accent bar and light-blue backdrop in PDF callout blocks.

### **16.3 Implementation notes for Codex**

1. **Shared tokens:** Create `@styles/tokens.ts` exporting a minimal design token map pulled from Tailwind intent (grays, brand indigo, success/error, blue info). Import into both web components (for class decisions) and `pdfLayout.ts` (for RGBs).  
2. **Class-to-PDF mapping:** Document a mapping table:  
   * `text-gray-900` → `[31,41,55]`, `text-gray-800` → `[31,41,55]` at 90% intensity, `text-gray-700` → `[55,65,81]`.  
   * Borders `border-gray-300` → light gray stroke in PDF.  
   * Fills `bg-gray-100/50` → light gray row fills.  
3. **Typography scale:** Keep the PDF font sizes already specified (H1 24 / H2 16 / H3 13 / body 11 / small 10\) and ensure web headings use Tailwind `text-2xl / text-xl / text-lg / text-base / text-sm` respectively to match perceived sizes.  
4. **Future theme growth:** If Tailwind theme gets extended (colors/spacing), update `tokens.ts` and `pdfLayout.ts` only—no component rewrites. Add a snapshot PDF test to catch drift.

---

## **17\) Non-functional & Platform Considerations**

* **Next.js perf & security:** Current `next.config.js` sets strict mode, SWC minify, compression, long-term caching for static assets, and secure headers. Keep PDF generation server-side; do not expose internal PDF helpers client-side.  
* **PostCSS/Tailwind tooling:** `postcss.config.js` includes Tailwind and Autoprefixer; no changes needed.  
* **Build determinism:** Use `generateBuildId` based on git hash; include the same build id in the PDF footer for traceability.

---

## **18\) Action Items**

1. Add `@styles/tokens.ts` and wire to both web & PDF.  
2. Extend Tailwind `content` globs to cover any new folders.  
3. Implement table zebra striping and header fill in PDF to mirror `.prose` styles.  
4. Implement blue callout block styling for “Success Metric” in PDF.  
5. Add snapshot tests to detect visual token drift.

---

## **19\) Starter Code Snippets (for Codex)**

### **19.1 Shared design tokens — `@styles/tokens.ts`**

// Shared color and font tokens for web \+ PDF

// Derived from Tailwind and globals.css

export const COLORS \= {

  primary: \[79, 70, 229\], // indigo-600

  text: \[31, 41, 55\], // gray-900

  muted: \[107, 114, 128\], // gray-500

  border: \[209, 213, 219\], // gray-300

  background: \[249, 250, 251\], // gray-50

  success: \[16, 185, 129\], // green-500

  danger: \[239, 68, 68\], // red-500

  info: \[59, 130, 246\] // blue-500

};

export const FONT\_SIZES \= {

  h1: 24,

  h2: 16,

  h3: 13,

  body: 11,

  small: 10

};

export const FONT\_FAMILY \= {

  base: "Inter, Helvetica, Arial, sans-serif"

};

### **19.2 PDF color map usage — `pdfLayout.ts`**

import { COLORS, FONT\_SIZES, FONT\_FAMILY } from "@/styles/tokens";

import jsPDF from "jspdf";

export const PAGE \= { width: 210, height: 297, marginX: 20, marginY: 20 };

export function setBrandHeader(doc: jsPDF, title: string, date: string) {

  // Header band

  doc.setFillColor(...COLORS.primary);

  doc.rect(0, 0, PAGE.width, 20, "F");

  doc.setTextColor(255, 255, 255);

  doc.setFontSize(FONT\_SIZES.h1);

  doc.text(title, PAGE.marginX, 13);

  doc.setFontSize(FONT\_SIZES.small);

  doc.text(date, PAGE.width \- PAGE.marginX \- 40, 13);

  doc.setTextColor(...COLORS.text);

}

export function drawTableHeader(doc: jsPDF, headers: string\[\], y: number): number {

  doc.setFontSize(FONT\_SIZES.small);

  doc.setFillColor(...COLORS.background);

  doc.setDrawColor(...COLORS.border);

  const rowHeight \= 8;

  let x \= PAGE.marginX;

  headers.forEach((h) \=\> {

    doc.rect(x, y, 40, rowHeight, "FD");

    doc.text(h, x \+ 2, y \+ 5);

    x \+= 40;

  });

  return y \+ rowHeight;

}

export function drawBulletList(doc: jsPDF, bullets: string\[\], startY: number): number {

  let y \= startY;

  doc.setFontSize(FONT\_SIZES.body);

  bullets.forEach((b) \=\> {

    y \+= 5;

    doc.circle(PAGE.marginX \+ 1.5, y \- 1.5, 0.8, "F");

    doc.text(b, PAGE.marginX \+ 5, y);

    if (y \> PAGE.height \- PAGE.marginY) {

      doc.addPage();

      y \= PAGE.marginY;

    }

  });

  return y \+ 5;

}

### **19.3 Example `tokens.ts` import in Tailwind theme (optional future alignment)**

// tailwind.config.js (future enhancement)

import { COLORS } from "./src/styles/tokens.ts";

export default {

  theme: {

    extend: {

      colors: {

        brand: {

          600: \`rgb(${COLORS.primary.join(",")})\`,

        },

        success: \`rgb(${COLORS.success.join(",")})\`,

        danger: \`rgb(${COLORS.danger.join(",")})\`,

      },

      fontFamily: {

        sans: \['Inter', 'Helvetica', 'Arial', 'sans-serif'\],

      },

    },

  },

};

---

### **19.4 Purpose**

These snippets provide Codex with immediate scaffolding to:

* Synchronize web and PDF theme colors and fonts.  
* Ensure visual parity by referencing a single token source.  
* Simplify maintenance: any future Tailwind color change automatically reflected in PDFs via `tokens.ts` import.

Done\! I added a complete “Starter Code Snippets” section for Codex that includes:

* A shared `@styles/tokens.ts` module defining **colors, font sizes, and font families** based on your Tailwind config.  
* Example usage in `pdfLayout.ts` for headers, tables, and bullet lists.  
* A Tailwind integration snippet showing how to import those tokens for future parity.

This ensures any theme or brand update you make in Tailwind automatically syncs to your PDF styling. Would you like me to extend this with chart color and gradient token support for your `ClientCharts.tsx` components next?

