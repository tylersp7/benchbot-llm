## Implementation log — 2025-02-14

- ♻️ Reordered the “Full Report” markdown panel directly beneath the export buttons and autofocus the PDF download button so the viewport starts at the top of the results section.
- ♻️ Swapped the client download back to the `/api/generate-pdf-report` route so PDFs use the jsPDF layout engine (fonts & sanitization preserved; no html2canvas rasterization).
- ✅ Embedded `Noto Sans PDF` (regular + bold) under `frontend/public/fonts/` and registered the faces in `frontend/styles/globals.css` and the server PDF builder.
- ✅ Added `.pdf-snapshot` utilities plus pseudo-element suppression and bounded callout accents so html2canvas captures clean glyphs.
- ✅ Rebuilt `frontend/components/PDFGenerator.tsx` to wait for `document.fonts`, clone the `[data-pdf-root]` subtree, hide `[data-pdf-exclude]` controls, and generate multi-page A4 PDFs with slugged filenames.
- ✅ Tagged the live results layout with `data-pdf-root` / `data-pdf-exclude` attributes to mirror the web UI while hiding buttons in exports (`frontend/pages/index.tsx`).
- ✅ Added unit coverage for filename sanitisation (`frontend/__tests__/unit/components/pdfGenerator.test.ts`).

Manual QA checklist:

1. Generate a report via the UI.
2. Click “Download PDF” and confirm the PDF opens at the top, uses Noto Sans, and matches the on-page layout.
3. Verify callouts show a short blue accent bar (no full-height purple stripe).
4. Validate the filename pattern `client-slug_period_BenchBot_Report.pdf`.

---

The original fix notes are retained below for historical context.

---

Yep — those artifacts are coming from how PDFGenerator.tsx captures the page (font not embedded + pseudo-element “icons” + a leaking callout accent style). Here’s a focused fix set you can apply in PDFGenerator.tsx (and a tiny CSS tweak) to make the download match the website:


---

What’s broken (from your latest PDF)

Garbage prefixes in headings like Ø=Ü° … Ø<ßÆ … Ø=ÝR → font/pseudo-icon glyphs being rasterized wrong. 

Tall purple line down the left of cards → accent line style leaking / full-height positioning during the capture. 



---

Fix, step by step

1) Embed a Unicode webfont and wait for it before capture

Add Noto Sans (or the exact web font you use on the site) and force the capture wrapper to use it. html2canvas will then rasterize actual glyphs instead of broken icon-font remnants.

globals.css (or a PDF-only CSS file)

/* /public/fonts/NotoSans-*.ttf (or WOFF2) */
@font-face {
  font-family: "Noto Sans PDF";
  src: url("/fonts/NotoSans-Regular.woff2") format("woff2"),
       url("/fonts/NotoSans-Regular.ttf") format("truetype");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "Noto Sans PDF";
  src: url("/fonts/NotoSans-Bold.woff2") format("woff2"),
       url("/fonts/NotoSans-Bold.ttf") format("truetype");
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

/* Force the snapshot subtree to use the embedded font */
.pdf-snapshot {
  font-family: "Noto Sans PDF", system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif;
}

> Commit the font files under /public/fonts/…. No install is needed on Vercel.



PDFGenerator.tsx (key bits)

// ensure this component runs on the client
'use client';

import { useEffect, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

export default function PDFGenerator({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      // wait for fonts & images before capture
      if (document?.fonts?.ready) await document.fonts.ready;
      // small settle for charts/images if needed
      await new Promise(r => setTimeout(r, 100));
      if (mounted) setReady(true);
    })();
    return () => { mounted = false; };
  }, []);

  async function handleDownload() {
    if (!ref.current) return;

    // capture options that reduce glyph issues
    const canvas = await html2canvas(ref.current, {
      useCORS: true,
      backgroundColor: '#ffffff',
      scale: 2,                       // crisp
      windowWidth: 1280,              // match your site width
      foreignObjectRendering: true,   // render real DOM, better with fonts
      logging: false
    });

    const img = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    // size image to page width, auto height
    const imgWidth = pageWidth;
    const imgHeight = canvas.height * (imgWidth / canvas.width);

    // multi-page slice
    let y = 0;
    while (y < imgHeight) {
      if (y > 0) pdf.addPage();
      pdf.addImage(img, 'PNG', 0, -y, imgWidth, imgHeight);
      y += pageHeight;
    }
    pdf.save('benchbot-report.pdf');
  }

  return (
    <>
      <div className="pdf-snapshot" ref={ref}>
        {children}
      </div>

      <button onClick={handleDownload} disabled={!ready} className="btn btn-primary">
        Download PDF
      </button>
    </>
  );
}

Why this helps:

foreignObjectRendering: true + waiting for document.fonts.ready ensures text uses the loaded webfont, not a fallback bitmap that produces Ø=….

scale: 2 and windowWidth give consistent layout/spacing with your site.


2) Remove/replace pseudo-element “icons” during capture

Those headers in the PDF contain invisible “icon font” prefixes (Tailwind before: utilities, etc.). When html2canvas rasterizes them, you’re getting Ø=Ü°–style junk. Hide pseudo-icons only for the snapshot subtree:

/* Kill pseudo content inside the snapshot to avoid odd glyphs */
.pdf-snapshot *::before,
.pdf-snapshot *::after {
  content: none !important;
}

If you want the icons, replace them with inline SVGs or plain Unicode (↑ ↓ ✓) directly in the JSX so html2canvas renders actual characters, not CSS-generated content.

3) Fix the purple accent bar (callouts)

In your site CSS the accent likely uses border-left or a ::before with height: 100%. During rasterization, transforms/rounding can make it run the full column. Make the accent explicitly bound to the card’s padding:

/* Callout card (what shows the long purple line) */
.pdf-snapshot .callout {
  position: relative;
  border: 1px solid #D1D5DB;        /* gray-300 */
  border-radius: 12px;
  background: #F0F9FF;              /* blue-50 */
  box-shadow: none;                  /* shadows rasterize poorly */
}

/* Replace border-left with a bounded accent bar inside the card */
.pdf-snapshot .callout::before {
  content: "";
  position: absolute;
  left: 8px;                         /* inside the card */
  top: 10px;
  bottom: 10px;                      /* bounded! not 100% */
  width: 4px;
  border-radius: 2px;
  background: #3B82F6;               /* blue-500 */
}

Then ensure the element that renders those “LIKELY / Budget reduction…” messages has className="callout".

4) Normalize headings/text before render (optional but safe)

If any strings still arrive with odd prefixes, strip them in JSX right before rendering:

const clean = (s = '') =>
  s.replace(/\u200B/g, '').replace(/^[^\p{L}\p{N}]+/u, '').trim();

<h2 className="text-2xl font-semibold">
  {clean(titleFromApi)}
</h2>


---

Optional (rock-solid parity): server render with headless Chrome

If you want pixel-perfect PDF without screenshot tricks:

Render the same report route on a Puppeteer/Chromium Lambda (e.g., @sparticuz/chromium, puppeteer-core), page.setContent(html) → page.pdf(); or

Use Satori/Resvg for charts + pdf-lib for composition.


This avoids html2canvas entirely and uses the browser’s layout engine, but requires a serverless function (Node runtime) and a small amount of setup.


---

Quick checklist to confirm the fix

The headings no longer show Ø=Ü°… or Ø<ßÆ…. 

The callout has a short blue accent inside the card, not a page-tall purple line.

Emoji/unicode arrows render as expected (or are replaced by inline SVG).

The PDF text looks like the website (spacing/weights match your Tailwind styles).


If you paste the relevant parts of PDFGenerator.tsx (the html2canvas call and the JSX for your callout/cards), I’ll drop in exact line edits with your component/prop names.
