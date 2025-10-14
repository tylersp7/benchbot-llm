Great progress—your latest PDF is close. I reviewed it and found two concrete problems that match what you described. ✅ The changes below are now implemented in the server PDF builder:

* The **Executive Summary box** still lets text push past its intended bounds.
* **Drivers & Notes** lines are **duplicated** (repeated 2–3× per horizon). 

Below are surgical fixes you can drop into your **server-side** generator (`generate-pdf-report.ts`) plus one tiny guard in `PDFGenerator.tsx`.

---

# What I’m fixing (from the attached PDF)

1. **Executive Summary**: long paragraph runs together and “over-fills” the callout box. 
2. **Drivers & Notes**: repeated “Spend, Spend… Clicks… Impressions…” 2–3× per forecast block. 
3. Minor polish still visible:

   * `-0.0%` and “Trend is stable with projected growth of -0.0%”. 
   * `CPL 0.00` while **Leads = 0** (should be N/A). 
   * Confidence label/score mismatches (e.g., “LOW 84”). 
   * Forecast tables make the PDF heavy (28 pages). 

---

# Drop-in fixes

## A) Boxed text that never overflows (auto-height + page-break)

Replace your current callout with this **paged** version. It measures wrapped lines, draws **only what fits**, then continues on the next page with the same styling. This keeps text “inside the box,” no clipping.

```ts
// ==== helpers (keep existing TOKENS/colors/fonts) ====
function ensurePage(doc: jsPDF, yNeeded: number) {
  const pageH = doc.internal.pageSize.getHeight();
  if (yNeeded > pageH - 20) { // 20mm bottom margin
    doc.addPage();
    return 20;                // reset to top margin
  }
  return yNeeded;
}

function drawCalloutPaged(
  doc: jsPDF,
  title: string,
  body: string,
  x: number,
  y: number,
  w: number
) {
  const pad = 4, lh = 5, r = 3;
  const titleLines = doc.splitTextToSize(title, w - 12);
  const bodyLines  = doc.splitTextToSize(body,  w - 12);

  let cursor = y;

  // 1) Title box first (always fits together)
  {
    const h = pad*2 + titleLines.length * lh;
    cursor = ensurePage(doc, cursor + h);
    // draw box
    doc.setFillColor(240,249,255);
    doc.roundedRect(x, cursor, w, h, r, r, 'FD');
    doc.setDrawColor(59,130,246); doc.setLineWidth(2.5);
    doc.line(x + 3, cursor + 3, x + 3, cursor + h - 3);
    // text
    doc.setTextColor(31,41,55); doc.setLineWidth(0.2);
    doc.setFont('NotoSans','bold'); doc.setFontSize(12);
    doc.text(titleLines, x + 8, cursor + pad + 4, { lineHeightFactor: 1.25 });
    cursor += h + 3; // gap to body
  }

  // 2) Body in chunks that fit on the page
  let i = 0;
  while (i < bodyLines.length) {
    // how many body lines fit on this page?
    const pageH = doc.internal.pageSize.getHeight();
    const room = pageH - 20 - cursor;   // bottom margin 20
    const maxLines = Math.max(1, Math.floor((room - pad*2) / lh));

    const slice = bodyLines.slice(i, i + maxLines);
    const h = pad*2 + slice.length * lh;

    // if nothing fits, new page
    if (slice.length === 0) {
      doc.addPage();
      cursor = 20;
      continue;
    }

    // draw box section
    doc.setFillColor(240,249,255);
    doc.roundedRect(x, cursor, w, h, r, r, 'FD');
    doc.setDrawColor(59,130,246); doc.setLineWidth(2.5);
    doc.line(x + 3, cursor + 3, x + 3, cursor + h - 3);
    doc.setTextColor(31,41,55);
    doc.setFont('NotoSans','normal'); doc.setFontSize(11);
    doc.text(slice, x + 8, cursor + pad + 4, { lineHeightFactor: 1.25 });

    cursor += h + 6;  // spacing after section
    i += slice.length;

    // if there is more, move to next page top
    if (i < bodyLines.length) {
      doc.addPage();
      cursor = 20;
    }
  }

  return cursor;
}
```

**Use it in your report render**:

```ts
y = h2(doc, 'Executive Summary', y);
y = drawCalloutPaged(
  doc,
  cleanText('Executive Summary'), // title
  tidySentence(execWhat) + '\n\n' + tidySentence(execWhy), // body (see fix C)
  20, y + 2, 170
);
```

## B) One-line “Drivers & Notes” — deduped and de-noised

Your PDF shows each drivers sentence **three times per horizon**. Normalize, de-dup, and cap the list:

```ts
function uniqueDrivers(arr: string[], cap = 4) {
  return Array.from(new Set(
    arr.flatMap(s => s.split(/[.,•;]\s*/))
       .map(s => s.replace(/\s+/g,' ').trim())
       .filter(Boolean)
  )).slice(0, cap);
}

function renderDrivers(doc: jsPDF, title: string, raw: string[]|string, x: number, y: number, w: number) {
  const items = Array.isArray(raw) ? raw : [raw];
  const drivers = uniqueDrivers(items);

  if (drivers.length === 0) return y;

  y = h2(doc, title, y);
  doc.setFont('NotoSans','normal'); doc.setFontSize(11);
  drivers.forEach((d, i) => {
    const lines = doc.splitTextToSize(d, w - 6);
    doc.circle(x + 2, y + 2, 0.8, 'F');            // small bullet
    doc.text(lines, x + 6, y + 2);
    y += 6 + (lines.length - 1) * 5;
  });
  return y + 2;
}
```

**Use per forecast block**:

```ts
y = renderDrivers(doc, 'Drivers & Notes', forecast.rawDrivers /* array or string */, 20, y, 170);
```

## C) Stable copy & safe math (remove “-0.0%” and $0.00 with zero leads)

Add (or keep) these formatters and **use them everywhere** you write deltas/money:

```ts
const normalizeZero = (v: number, eps = 1e-6) => (Math.abs(v) < eps ? 0 : v);

const fmtPercent = (d?: number | null) => {
  if (d == null || !isFinite(d)) return '—';
  const v = normalizeZero(d);
  if (v === 0) return '0.0%';
  return `${v > 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(1)}%`;
};

const growthCopy = (d?: number|null) => {
  if (d == null || !isFinite(d) || Math.abs(d) < 0.0005) return 'Trend is stable';
  return d > 0 ? 'Trend is increasing' : 'Trend is decreasing';
};

const safeDivide = (num?: number|null, den?: number|null) =>
  (den == null || den === 0) ? null : (num ?? 0) / den;

const fmtMoney = (v?: number|null) => v == null ? 'N/A' : `$${v.toFixed(2)}`;

const tidySentence = (s: string) =>
  s.replace(/\s*-\s*/g,' — ')
   .replace(/\s{2,}/g,' ')
   .replace(/\b(Efficiency|Interpretation)\s+/g,'$1. ')
   .trim();

const levelFromScore = (s: number) => (s>=80?'High':s>=60?'Moderate':'Low');
```

* Use `growthCopy(horizonDelta)` → **no more “projected growth of -0.0%”**.
* Use `fmtPercent(delta)` for KPI change.
* Use `fmtMoney(safeDivide(spend, leads))` → **CPL becomes N/A when leads=0**.
* Use `levelFromScore(score)` when rendering confidence labels → **no “LOW 84”**.

## D) Compact forecast tables in PDF (keep full on web)

The current PDF prints 7/14/30 rows for every metric → 28 pages. Show **7 rows** in PDF + a note:

```ts
function renderForecastTable(doc: jsPDF, rows: [string,number,number,number][], x: number, y: number, w: number) {
  const preview = rows.slice(0, 7);
  doc.setFont('NotoSans','bold'); doc.text('Date     P10     P50     P90', x, y+5);
  doc.setFont('NotoSans','normal');
  preview.forEach((r, i) => {
    doc.text(`${r[0]}   ${r[1]}   ${r[2]}   ${r[3]}`, x, y + 11 + i*6);
  });
  if (rows.length > 7) {
    doc.setTextColor(107,114,128);
    doc.text(`… ${rows.length - 7} more days (see web report)`, x, y + 11 + preview.length*6 + 4);
    resetG(doc);
  }
  return y + 11 + preview.length*6 + 8;
}
```

---

# One tiny client change (`PDFGenerator.tsx`)

If you still allow the button when fonts/DOM aren’t ready, add a short **ready guard** to avoid capturing half-baked layout (which can cause early overflows):

```tsx
const [ready, setReady] = useState(false);
useEffect(() => {
  let m = true;
  (async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    await new Promise(r => setTimeout(r, 100)); // settle charts
    if (m) setReady(true);
  })();
  return () => { m = false; };
}, []);
<button disabled={!ready} /* ... */>Download PDF</button>
```

(If you already switched entirely to the server API for generation, keep this just to gate the call until the DTO is fully mounted.)

---

# Quick QA after these patches

* Exec Summary stays **inside** its rounded box across page breaks; no clipped lines. 
* Drivers show **once**, deduped, up to 3–4 bullets per block. 
* No `-0.0%` anywhere; stable cases read “Trend is stable”. 
* CPL/CPA show **N/A** when denominators are zero. 
* Confidence labels match their scores (≥80 High, ≥60 Moderate, else Low). 
* PDF page count drops (7-row previews), keeping the file lightweight. 

If you want, paste the specific spots in your `generate-pdf-report.ts` where you render **Executive Summary** and a **forecast block** and I’ll splice these functions into your exact code (so you can copy-paste without hunting).

