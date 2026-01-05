import jsPDF from "jspdf";

export const PAGE = {
  width: 210,
  height: 297,
  marginX: 20,
  marginY: 20,
};

// Helper to convert hex color to RGB array
function hexToRgb(hex: string): [number, number, number] {
  if (!hex || typeof hex !== "string") return [0, 0, 0];
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, function (m, r, g, b) {
    return r + r + g + g + b + b;
  });
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16),
      ]
    : [0, 0, 0]; // Default to black if invalid
}

// Helper to load an image from a URL and return it as a base64 data URL
async function loadImageAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.error(`Failed to load image from ${url}: ${response.statusText}`);
      return null;
    }
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error(`Error loading image ${url}:`, error);
    return null;
  }
}

export const COLORS = {
  primary: [79, 70, 229] as [number, number, number],
  text: [31, 41, 55] as [number, number, number],
  muted: [107, 114, 128] as [number, number, number],
  light: [229, 231, 235] as [number, number, number],
  good: [16, 185, 129] as [number, number, number],
  bad: [239, 68, 68] as [number, number, number],
  warning: [217, 119, 6] as [number, number, number],
  info: [59, 130, 246] as [number, number, number],
};

export const FONTS = {
  h1: 24,
  h2: 16,
  h3: 13,
  body: 11,
  small: 9,
};

export const BACKGROUNDS = {
  info: [240, 249, 255] as [number, number, number],
  neutral: [249, 250, 251] as [number, number, number],
  accent: [237, 233, 254] as [number, number, number],
};

export function setFont(
  doc: jsPDF,
  size: number,
  weight: "normal" | "bold" = "normal"
): void {
  doc.setFont("NotoSans", weight);
  doc.setFontSize(size);
}

export function addPageIfNeeded(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > PAGE.height - PAGE.marginY) {
    doc.addPage();
    return PAGE.marginY;
  }
  return y;
}

export function textBlock(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  width: number,
  lineHeight = 5
): { y: number } {
  const cleanText = text ?? "";
  const lines = doc.splitTextToSize(cleanText, width);
  doc.text(lines, x, y);
  return { y: y + lines.length * lineHeight };
}

export function sectionHeader(
  doc: jsPDF,
  title: string,
  y: number,
  options?: { subtitle?: string; color?: [number, number, number] }
): number {
  y = addPageIfNeeded(doc, y, 12);
  setFont(doc, FONTS.h2, "bold");
  if (options?.color) {
    doc.setTextColor(...options.color);
  }
  doc.text(title, PAGE.marginX, y);

  doc.setTextColor(...COLORS.text);
  if (options?.subtitle) {
    setFont(doc, FONTS.body);
    doc.text(options.subtitle, PAGE.marginX, y + 6);
    return y + 12;
  }

  return y + 8;
}

export function renderBullets(
  doc: jsPDF,
  bullets: string[],
  startY: number
): number {
  let y = startY;
  setFont(doc, FONTS.body);

  bullets.forEach(bullet => {
    y = addPageIfNeeded(doc, y, 10);
    const lines = doc.splitTextToSize(
      `• ${bullet}`,
      PAGE.width - PAGE.marginX * 2
    );
    doc.text(lines, PAGE.marginX, y);
    y += lines.length * 5 + 3;
  });

  return y;
}

interface TableColumn {
  label: string;
  width?: number;
  align?: "left" | "right" | "center";
}

interface TableOptions {
  startY: number;
  columns: TableColumn[];
  rows: (string | number)[][];
  headerFill?: [number, number, number];
  zebra?: boolean;
  headerHeight?: number;
  rowHeight?: number;
}

export function renderTable(doc: jsPDF, options: TableOptions): number {
  const {
    startY,
    columns,
    rows,
    headerFill = [249, 250, 251],
    zebra = false,
    headerHeight = 8,
    rowHeight = 7,
  } = options;

  const availableWidth = PAGE.width - PAGE.marginX * 2;
  const totalDefinedWidth = columns.reduce(
    (sum, col) => sum + (col.width ?? 0),
    0
  );
  const undefinedColumns = columns.filter(col => !col.width).length;
  const fallbackWidth =
    undefinedColumns > 0
      ? (availableWidth - totalDefinedWidth) / undefinedColumns
      : 0;

  const columnWidths = columns.map(col => col.width ?? fallbackWidth);
  let y = Math.max(startY, PAGE.marginY);

  const drawHeader = () => {
    doc.setFillColor(...headerFill);
    setFont(doc, FONTS.body, "bold");

    const baseline = y + headerHeight - 2;
    doc.rect(PAGE.marginX, y, availableWidth, headerHeight, "F");

    let headerX = PAGE.marginX;
    columns.forEach((column, index) => {
      const width = columnWidths[index] ?? fallbackWidth;
      const align = column.align ?? "left";
      const textX =
        align === "right"
          ? headerX + width - 2
          : align === "center"
            ? headerX + width / 2
            : headerX + 2;
      doc.text(sanitizePdfText(column.label), textX, baseline, { align });
      headerX += width;
    });

    setFont(doc, FONTS.body);
    y += headerHeight + 2;
  };

  const ensureSpace = () => {
    if (y + rowHeight > PAGE.height - PAGE.marginY) {
      doc.addPage();
      y = PAGE.marginY;
      drawHeader();
    }
  };

  drawHeader();

  rows.forEach((row, rowIndex) => {
    ensureSpace();
    let x = PAGE.marginX;

    if (zebra && rowIndex % 2 === 0) {
      doc.setFillColor(250, 250, 250);
      doc.rect(x, y - 1, availableWidth, rowHeight, "F");
    }

    row.forEach((cell, colIndex) => {
      const column = columns[colIndex];
      const width = columnWidths[colIndex] ?? fallbackWidth;

      if (!column) {
        x += width;
        return;
      }

      const align = column.align ?? "left";
      const cellText =
        typeof cell === "number" ? cell.toLocaleString() : String(cell);
      const text = sanitizePdfText(cellText);
      const textX =
        align === "right"
          ? x + width - 2
          : align === "center"
            ? x + width / 2
            : x + 2;
      const lines = doc.splitTextToSize(text, width - 4);
      doc.text(lines, textX, y + rowHeight - 3, { align });
      x += width;
    });

    y += rowHeight;
  });

  return y;
}

interface CalloutOptions {
  title: string;
  icon?: string;
  body?: string;
  bullets?: string[];
  footnote?: string;
  background?: [number, number, number];
  borderColor?: [number, number, number];
}

const HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#\d+|#x[a-f0-9]+|[a-z]+);/gi, (_match, entity) => {
    if (entity[0] === "#") {
      const code =
        entity[1] === "x" || entity[1] === "X"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      if (Number.isFinite(code)) {
        return String.fromCodePoint(code);
      }
      return "";
    }
    const key = entity.toLowerCase();
    return HTML_ENTITIES[key] ?? `&${entity};`;
  });
}

/**
 * Sanitize text for safe PDF rendering
 * Lightweight version for performance-critical paths (tables, callouts)
 *
 * @param text - Text to sanitize
 * @returns Clean, PDF-safe text string
 */
function sanitizePdfText(text: string): string {
  if (!text) return "";

  // Normalize Unicode first for consistent rendering
  let cleaned = decodeHtmlEntities(text).normalize("NFC");

  // Fix encoding corruption (UTF-8 decoded as Latin-1)
  cleaned = cleaned
    .replace(/â€"/g, "—")
    .replace(/â€“/g, "–")
    .replace(/â€™/g, "'")
    .replace(/â€œ/g, '"')
    .replace(/â€/g, '"')
    .replace(/Ã—/g, "×")
    .replace(/Ã·/g, "÷")
    .replace(/Â°/g, "°");

  // Remove control characters and invalid Unicode
  cleaned = cleaned
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/\uFFFD/g, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2028\u2029]/g, " ")
    .replace(/[\r\n\t]+/g, " ");

  // Normalize whitespace
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  // Remove stray punctuation prefixes
  // NOTE: Using standard character class instead of Unicode properties (\p{L}\p{N})
  // for Babel compatibility (Babel doesn't support Unicode property escapes without plugin)
  return cleaned.replace(/^[^a-zA-Z0-9]+/, "").trim();
}

export function renderCallout(
  doc: jsPDF,
  startY: number,
  options: CalloutOptions
): number {
  const {
    title,
    icon,
    body,
    bullets = [],
    footnote,
    background = BACKGROUNDS.info,
    borderColor = COLORS.info,
  } = options;

  const contentWidth = PAGE.width - PAGE.marginX * 2 - 12;
  const lineHeight = 5;
  let y = addPageIfNeeded(doc, startY, 24);

  // Sanitize all text inputs
  const sanitizedTitle = sanitizePdfText(title);
  const titleText = icon ? `${icon} ${sanitizedTitle}` : sanitizedTitle;
  const titleLines = doc.splitTextToSize(titleText, contentWidth);
  const bodyLines = body
    ? doc.splitTextToSize(sanitizePdfText(body), contentWidth)
    : [];
  const sanitizedBullets = bullets.map(b => sanitizePdfText(b));
  const bulletLines = sanitizedBullets.flatMap(item =>
    doc.splitTextToSize(`• ${item}`, contentWidth)
  );
  const footnoteLines = footnote
    ? doc.splitTextToSize(sanitizePdfText(footnote), contentWidth)
    : [];

  const totalHeight =
    18 +
    titleLines.length * lineHeight +
    bodyLines.length * lineHeight +
    bulletLines.length * lineHeight +
    (bullets.length > 0 ? 4 : 0) +
    footnoteLines.length * (lineHeight - 1);

  y = addPageIfNeeded(doc, y, totalHeight);

  doc.setFillColor(...background);
  doc.setDrawColor(...COLORS.light);
  doc.roundedRect(
    PAGE.marginX,
    y,
    PAGE.width - PAGE.marginX * 2,
    totalHeight,
    4,
    4,
    "FD"
  );

  // Accent bar
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(2.5);
  doc.line(PAGE.marginX + 4, y + 6, PAGE.marginX + 4, y + totalHeight - 6);
  doc.setLineWidth(0.2);
  doc.setDrawColor(...COLORS.light);

  let cursorY = y + 10;
  setFont(doc, FONTS.h3, "bold");
  doc.text(titleLines, PAGE.marginX + 10, cursorY);
  cursorY += titleLines.length * lineHeight + 2;

  setFont(doc, FONTS.body);
  if (bodyLines.length) {
    doc.text(bodyLines, PAGE.marginX + 10, cursorY);
    cursorY += bodyLines.length * lineHeight + 2;
  }

  if (sanitizedBullets.length) {
    sanitizedBullets.forEach(item => {
      const lines = doc.splitTextToSize(`• ${item}`, contentWidth);
      doc.text(lines, PAGE.marginX + 10, cursorY);
      cursorY += lines.length * lineHeight;
    });
  }

  if (footnoteLines.length) {
    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.muted);
    doc.text(footnoteLines, PAGE.marginX + 10, cursorY + 2);
    doc.setTextColor(...COLORS.text);
    cursorY += footnoteLines.length * (lineHeight - 1) + 4;
  }

  return y + totalHeight + 6;
}

export interface KpiTableRow {
  metric: string;
  current: string;
  previous: string;
  changeLabel: string;
  changeValue: number | null;
  trend: "up" | "down" | "flat";
}

export function renderKpiTable(
  doc: jsPDF,
  rows: KpiTableRow[],
  startY: number
): number {
  if (!rows.length) return startY;

  const columnWidths = [55, 35, 35, 35, 30];
  const totalWidth = columnWidths.reduce((sum, width) => sum + width, 0);
  let y = addPageIfNeeded(doc, startY, 18);

  setFont(doc, FONTS.body, "bold");
  doc.setFillColor(237, 233, 254);
  doc.roundedRect(PAGE.marginX, y, totalWidth, 10, 3, 3, "F");
  doc.setTextColor(...COLORS.primary);
  const headers = ["Metric", "Current", "Previous", "Change", "Trend"];
  let headerX = PAGE.marginX + 4;
  headers.forEach((header, idx) => {
    doc.text(header, headerX, y + 7);
    headerX += columnWidths[idx] ?? 0;
  });

  y += 14;
  doc.setTextColor(...COLORS.text);

  rows.forEach((row, index) => {
    y = addPageIfNeeded(doc, y, 10);
    const rowFill =
      index % 2 === 0
        ? BACKGROUNDS.neutral
        : ([255, 255, 255] as [number, number, number]);
    doc.setFillColor(...rowFill);
    doc.roundedRect(PAGE.marginX, y - 6, totalWidth, 9, 2, 2, "F");

    let cellX = PAGE.marginX + 4;
    setFont(doc, FONTS.body, "bold");
    doc.text(sanitizePdfText(row.metric), cellX, y);

    setFont(doc, FONTS.body);
    cellX += columnWidths[0] ?? 0;
    doc.text(sanitizePdfText(row.current), cellX, y);
    cellX += columnWidths[1] ?? 0;
    doc.text(sanitizePdfText(row.previous), cellX, y);

    cellX += columnWidths[2] ?? 0;
    if (row.changeValue !== null) {
      const color =
        row.changeValue > 0
          ? COLORS.good
          : row.changeValue < 0
            ? COLORS.bad
            : COLORS.muted;
      doc.setTextColor(...color);
      doc.text(sanitizePdfText(row.changeLabel), cellX, y, { align: "right" });
      doc.setTextColor(...COLORS.text);
    } else {
      doc.text("—", cellX, y, { align: "right" });
    }

    cellX += columnWidths[3] ?? 0;
    const trendIcon =
      row.trend === "up" ? "↑" : row.trend === "down" ? "↓" : "→";
    doc.text(trendIcon, cellX + (columnWidths[4] ?? 0) / 2, y, {
      align: "center",
    });

    y += 11;
  });

  return y + 2;
}

export async function drawHeaderBand(
  doc: jsPDF,
  report: {
    client_name: string;
    period_label?: string;
    period_dates?: { current: string; previous: string };
  },
  brandPrimaryColor?: string | null, // Accept hex string
  logoUrl?: string | null // Accept logo URL
) {
  const actualBrandColor = brandPrimaryColor
    ? hexToRgb(brandPrimaryColor)
    : COLORS.primary;

  doc.setFillColor(...actualBrandColor);
  doc.rect(0, 0, PAGE.width, 38, "F"); // Header background band

  let startX = PAGE.marginX;
  const startY = 16;
  let logoHeight = 0;

  if (logoUrl) {
    try {
      const logoData = await loadImageAsBase64(logoUrl);
      if (logoData) {
        // Adjust logo size as needed
        const imgWidth = 30; // Max width for logo
        const imgHeight = 15; // Max height for logo
        const imgX = PAGE.marginX;
        const imgY = 10;
        doc.addImage(logoData, "PNG", imgX, imgY, imgWidth, imgHeight);
        startX = imgX + imgWidth + 5; // Adjust text start X after logo
        logoHeight = imgHeight;
      }
    } catch (error) {
      console.error("Error drawing logo on PDF:", error);
    }
  }

  doc.setTextColor(255, 255, 255);
  setFont(doc, FONTS.h1, "bold");
  doc.text(
    "FunnelLIFT AI Performance Report",
    startX + (PAGE.width - startX - PAGE.marginX) / 2,
    startY,
    { align: "center" }
  );

  setFont(doc, FONTS.body);
  const subtitle = `${report.client_name} • ${report.period_label ?? ""}`;
  doc.text(
    subtitle,
    startX + (PAGE.width - startX - PAGE.marginX) / 2,
    startY + 10,
    { align: "center" }
  );

  if (report.period_dates?.current) {
    setFont(doc, FONTS.small);
    doc.text(
      `Current: ${report.period_dates.current} | Previous: ${report.period_dates.previous ?? "n/a"}`,
      startX + (PAGE.width - startX - PAGE.marginX) / 2,
      startY + 16,
      { align: "center" }
    );
  }

  doc.setTextColor(...COLORS.text);
}

export function applyFooter(doc: jsPDF, tagline?: string) {
  const totalPages = doc.getNumberOfPages();

  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.muted);

    const footerY = PAGE.height - 10;
    const tag =
      tagline ?? "FunnelLIFT AI • Data-driven marketing intelligence";
    doc.text(tag, PAGE.marginX, footerY);
    doc.text(
      `Page ${page} / ${totalPages}`,
      PAGE.width - PAGE.marginX,
      footerY,
      {
        align: "right",
      }
    );
  }
  doc.setTextColor(...COLORS.text);
}

export function drawDivider(doc: jsPDF, y: number): number {
  doc.setDrawColor(...COLORS.light);
  doc.setLineWidth(0.4);
  doc.line(PAGE.marginX, y, PAGE.width - PAGE.marginX, y);
  return y + 4;
}
