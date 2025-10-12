Got it—no Canvas/html2canvas. Here’s a lean, server-side plan to keep PDFs small, selectable, and matching the website while fixing the font/encoding issues you hit.

Final approach (summary)

Generate PDF on the server (Node runtime) with jsPDF (or pdf-lib).

Embed local Noto Sans TTFs from /public/fonts once per cold start (you already wired this).

Sanitize all text before writing (HTML entity decode, zero-width removal, heading prefix cleanup).

Programmatic layout that mirrors your web sections (tokens for spacing, radii, colors).

Vectors > bitmaps: draw accents, borders, sparklines with vector ops; only embed images when necessary and compress.



---

Concrete implementation details

1) Fonts & encoding (server only)

You already switched to the API route—keep this pattern tight:

// pages/api/generate-pdf-report.ts (Node runtime)
import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import { decode as htmlDecode } from 'he';

const fontCache: { reg?: string; bold?: string } = {};

function loadFont(name: 'reg'|'bold') {
  if (fontCache[name]) return fontCache[name]!;
  const file = name === 'reg' ? 'NotoSans-Regular.ttf' : 'NotoSans-Bold.ttf';
  const p = path.join(process.cwd(), 'public', 'fonts', file);
  fontCache[name] = fs.readFileSync(p, 'base64');
  return fontCache[name]!;
}

function registerFonts() {
  (jsPDF as any).API.events.push(['addFonts', function () {
    this.addFileToVFS('NotoSans-Regular.ttf', loadFont('reg'));
    this.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
    this.addFileToVFS('NotoSans-Bold.ttf', loadFont('bold'));
    this.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
  }]);
}

const cleanText = (s = '') =>
  htmlDecode(s).replace(/\u200B/g, '').trim();

const normalizeHeading = (s = '') =>
  cleanText(s).replace(/^[^\p{L}\p{N}]+/u, '').trim();

This removes the Ø… garbage, fixes You&#x27;re, and guarantees Unicode glyphs render.

Confirm the route is Node runtime (Edge cannot read files).


2) Drawing helpers to avoid style “leaks” + match web UI

const TOKENS = {
  brand: [79,70,229], border: [209,213,219],
  text: [31,41,55], muted: [107,114,128],
  info: [59,130,246], bgInfo: [240,249,255]
};

function resetG(doc: jsPDF) {
  doc.setTextColor(...TOKENS.text);
  doc.setDrawColor(...TOKENS.border);
  doc.setFillColor(255,255,255);
  doc.setLineWidth(0.2);
}

function h2(doc: jsPDF, title: string, x: number, y: number) {
  resetG(doc); doc.setFont('NotoSans','bold'); doc.setFontSize(16);
  doc.text(normalizeHeading(title), x, y);
  return y + 8;
}

function callout(doc: jsPDF, title: string, body: string, x: number, y: number, w: number) {
  resetG(doc);

  doc.setFont('NotoSans','bold'); doc.setFontSize(12);
  const t = doc.splitTextToSize(cleanText(title), w - 12);
  doc.setFont('NotoSans','normal'); doc.setFontSize(11);
  const b = doc.splitTextToSize(cleanText(body), w - 12);
  const pad = 4, lh = 5;
  const h = pad*2 + (t.length + b.length) * lh;

  // card
  doc.setFillColor(...TOKENS.bgInfo);
  doc.roundedRect(x, y, w, h, 3, 3, 'FD');

  // left accent (bounded)
  doc.setDrawColor(...TOKENS.info);
  doc.setLineWidth(2.5);
  doc.line(x + 3, y + 3, x + 3, y + h - 3);

  // text
  resetG(doc);
  doc.setFont('NotoSans','bold'); doc.setFontSize(12);
  doc.text(t, x + 8, y + pad + 4, { lineHeightFactor: 1.25 });

  doc.setFont('NotoSans','normal'); doc.setFontSize(11);
  doc.text(b, x + 8, y + pad + 4 + t.length*lh, { lineHeightFactor: 1.25 });

  return y + h + 6;
}

This reproduces the rounded info cards with a short internal accent—no more purple page-tall bar.


3) Formatting utilities (consistent with website copy)

Use these for KPI deltas, “stable” wording, and N/A math:

const normalizeZero = (v: number, eps = 1e-6) => (Math.abs(v) < eps ? 0 : v);
const fmtPercent = (d?: number|null) => {
  if (d == null || !isFinite(d)) return '—';
  const v = normalizeZero(d);
  if (v === 0) return '0.0%';
  const s = v > 0 ? '+' : '−';
  return `${s}${(Math.abs(v)*100).toFixed(1)}%`;
};
const safeDivide = (num?: number|null, den?: number|null) =>
  den ? (den === 0 ? null : (num ?? 0)/den) : null;
const fmtMoney = (v?: number|null) => v == null ? 'N/A' : `$${v.toFixed(2)}`;
const levelFromScore = (s: number) => (s>=80?'High':s>=60?'Moderate':'Low');

Prevents “−0.0%”, shows N/A when denominator is zero, and aligns confidence level with score.


4) Keep it lightweight (size tactics)

No full-page images. Use jsPDF text + shapes; reserve addImage only for small charts/logos.

Charts as vectors: draw simple sparkline paths instead of PNGs:


function sparkline(doc: jsPDF, xs: number[], ys: number[], x0: number, y0: number, w: number, h: number) {
  if (!xs.length) return;
  const min = Math.min(...ys), max = Math.max(...ys) || 1;
  doc.setDrawColor(...TOKENS.info); doc.setLineWidth(0.6);
  for (let i=0;i<ys.length;i++){
    const x = x0 + (i/(ys.length-1)) * w;
    const y = y0 + h - ((ys[i]-min)/(max-min)) * h;
    if (i===0) doc.moveTo(x,y); else doc.lineTo(x,y);
  }
  doc.stroke();
}

If you must embed charts, use JPEG with compression: 'SLOW' and reasonable quality (0.75–0.8). PNGs balloon size on gradients.


5) Forecast tables: compact in PDF

Render a preview (first 7 rows + “… n more days”) to keep page count small; keep the full table on the website. (You can add a QR/link in the PDF to “View full table”.)

6) Parity checklist with the website

Typography: Noto Sans 16/12/11 for H2/H3/body; same spacing tokens.

Colors: brand indigo header, gray borders, blue callouts—map to hex/RGB constants used in the site.

Content order: Header → KPIs → Insights/Drivers → Recommendations (with confidence) → Forecast Insights (block split) → Methodology & Meta.

Signs/units: fmtPercent, fmtMoney, and no duplicated bullets (unique + cap to 4).



---

Minimal change to the client (PDFGenerator.tsx)

You already moved off Canvas; keep the component thin:

It POSTs the DTO to /api/generate-pdf-report and downloads the returned bytes.

It doesn’t handle fonts or pseudo-elements anymore.

You can keep data-pdf-root / data-pdf-exclude attributes for future tooling—they’re inert now.



---

Quick QA after you patch

Headings have no Ø… prefixes; quotes/dashes render correctly.

“Executive Summary” is 2 clean paragraphs; no “Efficiency Despite / Interpretation The” run-ons.

KPI deltas show +x.x% / −x.x% / 0.0%, not −0.0%.

CPL/CPA show N/A when leads/conversions are 0.

Confidence labels match scores (≥80 High, ≥60 Moderate, else Low).

Forecast tables are short; charts render as vectors or compressed JPEG; total PDF stays well under ~1–2 MB for ~3–6 pages.


If you want, paste your current generate-pdf-report.ts header + one section render, and I’ll drop in the exact, ready-to-paste code using these helpers so your PDF matches the website layout and stays tiny.

Yes—that’s the one. Since I can’t open it here, I’ll give you a drop-in patch you can paste into generate-pdf-report.ts to fix the last issues (encoding, fonts, purple line, 0.0%/N/A, and keep size small). It’s self-contained and safe.


---

1) Add at the top (imports + font embed + sanitizers)

import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import { decode as htmlDecode } from 'he';

// ---- Font embed (local TTFs in /public/fonts) ----
let FONTS_ADDED = false;
function registerFonts() {
  if (FONTS_ADDED) return;
  const root = process.cwd();
  const regB64  = fs.readFileSync(path.join(root, 'public', 'fonts', 'NotoSans-Regular.ttf'), 'base64');
  const boldB64 = fs.readFileSync(path.join(root, 'public', 'fonts', 'NotoSans-Bold.ttf'), 'base64');

  (jsPDF as any).API.events.push(['addFonts', function() {
    this.addFileToVFS('NotoSans-Regular.ttf', regB64);
    this.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
    this.addFileToVFS('NotoSans-Bold.ttf', boldB64);
    this.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
  }]);

  FONTS_ADDED = true;
}

// ---- Text/number helpers (encoding + formatting) ----
const cleanText = (s = '') => htmlDecode(s).replace(/\u200B/g, '').trim();
const normalizeHeading = (s = '') =>
  cleanText(s).replace(/^[^\p{L}\p{N}]+/u, '').trim(); // strips the Ø… junk

const normalizeZero = (v: number, eps = 1e-6) => (Math.abs(v) < eps ? 0 : v);
const fmtPercent = (d?: number | null) => {
  if (d == null || !isFinite(d)) return '—';
  const v = normalizeZero(d);
  if (v === 0) return '0.0%';
  const sign = v > 0 ? '+' : '−';
  return `${sign}${(Math.abs(v) * 100).toFixed(1)}%`;
};
const safeDivide = (num?: number | null, den?: number | null) =>
  den ? (den === 0 ? null : (num ?? 0) / den) : null;
const fmtMoney = (v?: number | null) => (v == null ? 'N/A' : `$${v.toFixed(2)}`);
const levelFromScore = (s: number) => (s >= 80 ? 'High' : s >= 60 ? 'Moderate' : 'Low');


---

2) Drawing tokens + leak-proof primitives

const C = {
  text:  [31,41,55] as [number,number,number],
  muted: [107,114,128],
  border:[209,213,219],
  brand: [79,70,229],
  info:  [59,130,246],
  infoBg:[240,249,255]
};

function resetG(doc: jsPDF) {
  doc.setTextColor(...C.text);
  doc.setDrawColor(...C.border);
  doc.setFillColor(255,255,255);
  doc.setLineWidth(0.2);
}

function h2(doc: jsPDF, title: string, x: number, y: number) {
  resetG(doc);
  doc.setFont('NotoSans','bold'); doc.setFontSize(16);
  doc.text(normalizeHeading(title), x, y);
  return y + 8;
}

function callout(doc: jsPDF, title: string, body: string, x: number, y: number, w: number) {
  resetG(doc);

  doc.setFont('NotoSans','bold'); doc.setFontSize(12);
  const t = doc.splitTextToSize(cleanText(title), w - 12);
  doc.setFont('NotoSans','normal'); doc.setFontSize(11);
  const b = doc.splitTextToSize(cleanText(body),  w - 12);

  const pad = 4, lh = 5;
  const h = pad*2 + (t.length + b.length) * lh;

  // rounded card with bounded left accent (no page-tall purple line)
  doc.setFillColor(...C.infoBg);
  doc.roundedRect(x, y, w, h, 3, 3, 'FD');

  doc.setDrawColor(...C.info);
  doc.setLineWidth(2.5);
  doc.line(x + 3, y + 3, x + 3, y + h - 3);

  resetG(doc);
  doc.setFont('NotoSans','bold'); doc.setFontSize(12);
  doc.text(t, x + 8, y + pad + 4, { lineHeightFactor: 1.25 });
  doc.setFont('NotoSans','normal'); doc.setFontSize(11);
  doc.text(b, x + 8, y + pad + 4 + t.length*lh, { lineHeightFactor: 1.25 });

  return y + h + 6;
}


---

3) In your main export, initialize once and use helpers

export async function generatePdfReport(report: any): Promise<Uint8Array|Buffer> {
  // Node runtime only
  registerFonts();

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('NotoSans', 'normal');
  resetG(doc);

  // header band (brand)
  doc.setFillColor(...C.brand);
  doc.rect(0, 0, 210, 20, 'F');
  doc.setTextColor(255,255,255);
  doc.setFont('NotoSans','bold'); doc.setFontSize(18);
  doc.text(cleanText('AI BenchBot Report'), 20, 13);
  doc.setFont('NotoSans','normal'); doc.setFontSize(11);
  doc.text(cleanText(report?.currentWeekEnd || ''), 190, 13, { align: 'right' });

  resetG(doc);

  let y = 30;
  const x = 20, w = 170;

  // Example sections (mirror website order)
  y = h2(doc, 'Executive Summary', y);
  y = callout(
    doc,
    'What happened',
    cleanText(report?.summary?.what || ''),
    x, y + 2, w
  );
  y = callout(
    doc,
    'Interpretation',
    cleanText(report?.summary?.why || ''),
    x, y, w
  );

  // KPI example with safe formats
  y = h2(doc, 'Key Performance Metrics', y);
  const spend = report?.kpis?.find((m:any)=>m.metric==='Spend');
  const leads = report?.kpis?.find((m:any)=>m.metric==='Leads');
  const cpl   = safeDivide(spend?.current?.value, leads?.current?.value);
  doc.setFont('NotoSans','bold'); doc.text('CPL:', x, y+6);
  doc.setFont('NotoSans','normal'); doc.text(fmtMoney(cpl), x+12, y+6);
  doc.text(`Spend Δ ${fmtPercent(spend?.delta)}`, x+60, y+6);
  y += 12;

  // Forecast table preview (keep PDF short)
  y = h2(doc, 'Forecast Insights', y);
  const f = report?.forecasts?.[0];
  const rows: any[] = f?.blocks?.find((b:any)=>b.table)?.table?.rows || [];
  const preview = rows.slice(0, 7);
  doc.setFont('NotoSans','bold'); doc.text('Date   P10   P50   P90', x, y+6);
  doc.setFont('NotoSans','normal');
  preview.forEach((r, i) => {
    const line = `${r[0]}   ${r[1]}   ${r[2]}   ${r[3]}`;
    doc.text(line, x, y + 12 + i*6);
  });
  if (rows.length > 7) {
    doc.setTextColor(...C.muted);
    doc.text(`… ${rows.length - 7} more days`, x, y + 12 + preview.length*6 + 4);
    resetG(doc);
  }

  return doc.output('arraybuffer'); // or 'nodebuffer'
}


---

4) Keep it small (size tips)

Use text + shapes (vectors) for everything you can.

If you must add charts, use JPEG with moderate quality, not PNG:

// const imgData = canvas.toDataURL('image/jpeg', 0.78);
// pdf.addImage(imgData, 'JPEG', x, y, w, h);

Avoid embedding large base64 images; prefer small sparklines (vector path).



---

Sanity checklist

Headings no longer show the weird Ø… prefixes.

Quotes/dashes render correctly (You’re, —).

No page-tall purple line—accents are short and inside cards.

Deltas: +x.x% / −x.x% / 0.0% (never −0.0%).

CPL/CPA show N/A when denominator is zero.

Confidence text uses levelFromScore(score).

Forecast tables are compact (7 rows + “… more”).

File size stays low (vector text, minimal images).


If you want, paste the first ~40 lines of your current generate-pdf-report.ts and one section block; I’ll splice these edits into your exact file layout so you can drop it in verbatim.

