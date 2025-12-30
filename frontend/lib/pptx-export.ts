import PptxGenJS from "pptxgenjs";
import { ClientReportV2 } from "./report-dto";

// Helper to sanitize text
const clean = (text: string | null | undefined) => text ?? "";

export async function buildPptxBuffer(report: ClientReportV2): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";

  // Define corporate colors
  const COLOR_PRIMARY = "1F4E79"; // Dark Blue
  const COLOR_ACCENT = "4472C4"; // Blue
  const COLOR_SUCCESS = "10B981"; // Green
  const COLOR_WARNING = "F59E0B"; // Amber
  const COLOR_DANGER = "EF4444"; // Red
  const COLOR_GRAY = "6B7280";

  // ==========================================
  // SLIDE 1: Title Slide
  // ==========================================
  const slide1 = pptx.addSlide();
  slide1.background = { color: "F3F4F6" };
  
  // Title
  slide1.addText("Marketing Performance Report", {
    x: 1, y: 2, w: "80%", h: 1,
    fontSize: 36, color: COLOR_PRIMARY, bold: true, align: "left"
  });

  // Client Name & Date
  slide1.addText(`${clean(report.client_name)}
${clean(report.period_label)}`, {
    x: 1, y: 3, w: "80%", h: 1.5,
    fontSize: 24, color: COLOR_GRAY, align: "left"
  });

  // Footer
  slide1.addText(`Generated via BenchBot AI • ${new Date().toLocaleDateString()}`, {
    x: 1, y: 6.5, w: "80%", h: 0.5,
    fontSize: 12, color: "9CA3AF"
  });

  // ==========================================
  // SLIDE 2: Executive Summary
  // ==========================================
  if (report.interpretation) {
    const slide2 = pptx.addSlide();
    slide2.addText("Executive Summary", {
      x: 0.5, y: 0.5, w: "90%", h: 0.5,
      fontSize: 24, color: COLOR_PRIMARY, bold: true
    });

    slide2.addText(clean(report.interpretation), {
      x: 0.5, y: 1.5, w: "90%", h: 5,
      fontSize: 16, color: "374151", valign: "top"
    });
  }

  // ==========================================
  // SLIDE 3: KPI Overview (Table)
  // ==========================================
  const slide3 = pptx.addSlide();
  slide3.addText("KPI Overview", {
    x: 0.5, y: 0.5, w: "90%", h: 0.5,
    fontSize: 24, color: COLOR_PRIMARY, bold: true
  });

  const headerStyle = { fill: { color: COLOR_ACCENT }, color: 'FFFFFF', bold: true as const };
  const kpiRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Metric', options: headerStyle },
      { text: 'Current', options: headerStyle },
      { text: 'Previous', options: headerStyle },
      { text: 'Change', options: headerStyle },
      { text: 'Trend', options: headerStyle }
    ]
  ];
  (report.high_level ?? []).forEach(kpi => {
    const trendSymbol = kpi.trend_direction === 'up' ? '↑' : kpi.trend_direction === 'down' ? '↓' : '→';

    // Format numbers decently
    const current = typeof kpi.current === 'number'
      ? (kpi.current % 1 !== 0 ? kpi.current.toFixed(2) : kpi.current.toString())
      : String(kpi.current);

    const prev = typeof kpi.previous === 'number'
      ? (kpi.previous % 1 !== 0 ? kpi.previous.toFixed(2) : kpi.previous.toString())
      : String(kpi.previous);

    const change = kpi.pct_change != null ? `${kpi.pct_change.toFixed(1)}%` : "-";

    kpiRows.push([
      { text: kpi.label },
      { text: current },
      { text: prev },
      { text: change },
      { text: trendSymbol }
    ]);
  });

  slide3.addTable(kpiRows, {
    x: 0.5, y: 1.5, w: 9,
    fontSize: 14,
    border: { pt: 1, color: "E5E7EB" },
    fill: { color: "FFFFFF" }
  });

  // ==========================================
  // SLIDES 4+: Forecasts (Charts)
  // ==========================================
  (report.forecasts ?? []).forEach(forecast => {
    const slide = pptx.addSlide();
    slide.addText(`${forecast.metric} - ${forecast.horizon_days} Day Forecast`, {
      x: 0.5, y: 0.5, w: "90%", h: 0.5,
      fontSize: 20, color: COLOR_PRIMARY, bold: true
    });

    // Prepare chart data
    // PptxGenJS expects data like: 
    // [{ name: "Series1", labels: ["Jan", "Feb"], values: [10, 20] }]
    
    // Extract series from the forecast blocks table if available
    // Find a block that has a table property defined
    const tableBlock = forecast.blocks?.find(b => b.table != null);

    if (tableBlock?.table) {
      const rows = tableBlock.table.rows;
      // rows[0] is header: ["Date", "P10", "P50", "P90"]
      // rows[1+] are data
      
      const labels = rows.map(r => String(r[0])); // Dates
      const p10 = rows.map(r => Number(r[1]));
      const p50 = rows.map(r => Number(r[2]));
      const p90 = rows.map(r => Number(r[3]));

      const chartData = [
        { name: "P90 (High)", labels: labels, values: p90 },
        { name: "P50 (Median)", labels: labels, values: p50 },
        { name: "P10 (Low)", labels: labels, values: p10 }
      ];

      slide.addChart(pptx.ChartType.line, chartData, {
        x: 0.5, y: 1.5, w: 9, h: 4,
        showLegend: true,
        legendPos: 'b',
        lineSmooth: true,
        chartColors: [COLOR_SUCCESS, COLOR_ACCENT, COLOR_DANGER], // P90, P50, P10
        lineDataSymbol: 'none'
      });
    } else {
      slide.addText("Chart data unavailable", { x: 0.5, y: 2 });
    }
  });

  // ==========================================
  // SLIDE Last: Recommendations
  // ==========================================
  const slideRec = pptx.addSlide();
  slideRec.addText("Strategic Recommendations", {
    x: 0.5, y: 0.5, w: "90%", h: 0.5,
    fontSize: 24, color: COLOR_PRIMARY, bold: true
  });

  let yPos = 1.5;
  (report.recommendations ?? []).slice(0, 4).forEach(rec => {
    slideRec.addText(`• ${clean(rec.title)}`, {
      x: 0.5, y: yPos, w: "90%", h: 0.4,
      fontSize: 16, color: "111827", bold: true
    });
    yPos += 0.4;
    
    if (rec.actions) {
       rec.actions.forEach(action => {
         slideRec.addText(`  - ${action}`, {
           x: 0.5, y: yPos, w: "90%", h: 0.3,
           fontSize: 14, color: "4B5563"
         });
         yPos += 0.3;
       });
    }
    yPos += 0.2; // spacer
  });

  // Generate buffer
  // Note: 'nodebuffer' returns a Buffer in Node.js environment
  const buffer = await pptx.write({ outputType: 'nodebuffer' }) as Buffer;
  return buffer;
}
