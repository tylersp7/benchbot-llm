/**
 * Mobile-Optimized PDF Layout
 *
 * Portrait-oriented template designed for viewing on mobile devices.
 * Key differences from desktop layout:
 * - Narrower margins for more content space
 * - Smaller, more compact fonts
 * - Simplified callout boxes
 * - Reduced table complexity (fewer columns)
 * - QR code linking to full web report
 *
 * @module lib/pdf-layout-mobile
 */

import jsPDF from "jspdf";

// Mobile-optimized page dimensions (A5 for more compact PDF)
export const MOBILE_PAGE = {
  width: 148, // A5 width in mm
  height: 210, // A5 height in mm
  marginX: 10,
  marginY: 12,
};

// Compact color palette (same as desktop for consistency)
export const MOBILE_COLORS = {
  primary: [79, 70, 229] as [number, number, number],
  text: [31, 41, 55] as [number, number, number],
  muted: [107, 114, 128] as [number, number, number],
  light: [229, 231, 235] as [number, number, number],
  good: [16, 185, 129] as [number, number, number],
  bad: [239, 68, 68] as [number, number, number],
  warning: [217, 119, 6] as [number, number, number],
  info: [59, 130, 246] as [number, number, number],
};

// Smaller fonts for mobile readability
export const MOBILE_FONTS = {
  h1: 18,
  h2: 13,
  h3: 11,
  body: 9,
  small: 7,
};

export const MOBILE_BACKGROUNDS = {
  info: [240, 249, 255] as [number, number, number],
  neutral: [249, 250, 251] as [number, number, number],
  accent: [237, 233, 254] as [number, number, number],
};

function hexToRgb(hex: string): [number, number, number] {
  if (!hex || typeof hex !== "string") return [0, 0, 0];
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, function (_m, r, g, b) {
    return r + r + g + g + b + b;
  });
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16),
      ]
    : [0, 0, 0];
}

export function setMobileFont(
  doc: jsPDF,
  size: number,
  weight: "normal" | "bold" = "normal"
): void {
  doc.setFont("NotoSans", weight);
  doc.setFontSize(size);
}

export function mobileAddPageIfNeeded(
  doc: jsPDF,
  y: number,
  needed: number
): number {
  if (y + needed > MOBILE_PAGE.height - MOBILE_PAGE.marginY) {
    doc.addPage([MOBILE_PAGE.width, MOBILE_PAGE.height]);
    return MOBILE_PAGE.marginY;
  }
  return y;
}

export function mobileSectionHeader(
  doc: jsPDF,
  title: string,
  y: number,
  options?: { subtitle?: string; color?: [number, number, number] }
): number {
  y = mobileAddPageIfNeeded(doc, y, 10);
  setMobileFont(doc, MOBILE_FONTS.h2, "bold");
  if (options?.color) {
    doc.setTextColor(...options.color);
  }
  doc.text(title, MOBILE_PAGE.marginX, y);

  doc.setTextColor(...MOBILE_COLORS.text);
  if (options?.subtitle) {
    setMobileFont(doc, MOBILE_FONTS.small);
    doc.text(options.subtitle, MOBILE_PAGE.marginX, y + 4);
    return y + 9;
  }

  return y + 6;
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
    return HTML_ENTITIES[key] ?? "";
  });
}

function sanitizePdfText(text: string): string {
  if (!text) return "";

  let cleaned = decodeHtmlEntities(text).normalize("NFC");

  // Fix common encoding issues
  cleaned = cleaned
    .replace(/Ã—/g, "x")
    .replace(/Ã·/g, "/")
    .replace(/Â°/g, "deg");

  // Remove control characters and invalid Unicode
  cleaned = cleaned
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/\uFFFD/g, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2028\u2029]/g, " ")
    .replace(/[\r\n\t]+/g, " ");

  // Normalize whitespace
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  return cleaned.replace(/^[^a-zA-Z0-9]+/, "").trim();
}

interface MobileCalloutOptions {
  title: string;
  icon?: string;
  body?: string;
  bullets?: string[];
  background?: [number, number, number];
  borderColor?: [number, number, number];
}

export function renderMobileCallout(
  doc: jsPDF,
  startY: number,
  options: MobileCalloutOptions
): number {
  const {
    title,
    icon,
    body,
    bullets = [],
    background = MOBILE_BACKGROUNDS.info,
    borderColor = MOBILE_COLORS.info,
  } = options;

  const contentWidth = MOBILE_PAGE.width - MOBILE_PAGE.marginX * 2 - 8;
  const lineHeight = 4;
  let y = mobileAddPageIfNeeded(doc, startY, 16);

  const sanitizedTitle = sanitizePdfText(title);
  const titleText = icon ? `${icon} ${sanitizedTitle}` : sanitizedTitle;
  const titleLines = doc.splitTextToSize(titleText, contentWidth);
  const bodyLines = body
    ? doc.splitTextToSize(sanitizePdfText(body), contentWidth)
    : [];
  const sanitizedBullets = bullets.map(b => sanitizePdfText(b));
  const bulletLines = sanitizedBullets.flatMap(item =>
    doc.splitTextToSize(`- ${item}`, contentWidth)
  );

  const totalHeight =
    12 +
    titleLines.length * lineHeight +
    bodyLines.length * lineHeight +
    bulletLines.length * lineHeight +
    (bullets.length > 0 ? 2 : 0);

  y = mobileAddPageIfNeeded(doc, y, totalHeight);

  doc.setFillColor(...background);
  doc.setDrawColor(...MOBILE_COLORS.light);
  doc.roundedRect(
    MOBILE_PAGE.marginX,
    y,
    MOBILE_PAGE.width - MOBILE_PAGE.marginX * 2,
    totalHeight,
    3,
    3,
    "FD"
  );

  // Accent bar (thinner for mobile)
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(2);
  doc.line(
    MOBILE_PAGE.marginX + 3,
    y + 4,
    MOBILE_PAGE.marginX + 3,
    y + totalHeight - 4
  );
  doc.setLineWidth(0.2);
  doc.setDrawColor(...MOBILE_COLORS.light);

  let cursorY = y + 7;
  setMobileFont(doc, MOBILE_FONTS.h3, "bold");
  doc.text(titleLines, MOBILE_PAGE.marginX + 7, cursorY);
  cursorY += titleLines.length * lineHeight + 2;

  setMobileFont(doc, MOBILE_FONTS.body);
  if (bodyLines.length) {
    doc.text(bodyLines, MOBILE_PAGE.marginX + 7, cursorY);
    cursorY += bodyLines.length * lineHeight + 1;
  }

  if (sanitizedBullets.length) {
    sanitizedBullets.forEach(item => {
      const lines = doc.splitTextToSize(`- ${item}`, contentWidth);
      doc.text(lines, MOBILE_PAGE.marginX + 7, cursorY);
      cursorY += lines.length * lineHeight;
    });
  }

  return y + totalHeight + 4;
}

export interface MobileKpiRow {
  metric: string;
  current: string;
  change: string;
  changeValue: number | null;
  trend: "up" | "down" | "flat";
}

// Simplified 3-column table for mobile (Metric, Current, Change)
export function renderMobileKpiTable(
  doc: jsPDF,
  rows: MobileKpiRow[],
  startY: number
): number {
  if (!rows.length) return startY;

  const columnWidths = [55, 35, 38]; // Metric, Current, Change
  const totalWidth = columnWidths.reduce((sum, width) => sum + width, 0);
  let y = mobileAddPageIfNeeded(doc, startY, 14);

  // Header
  setMobileFont(doc, MOBILE_FONTS.body, "bold");
  doc.setFillColor(237, 233, 254);
  doc.roundedRect(MOBILE_PAGE.marginX, y, totalWidth, 8, 2, 2, "F");
  doc.setTextColor(...MOBILE_COLORS.primary);
  const headers = ["Metric", "Current", "Change"];
  let headerX = MOBILE_PAGE.marginX + 3;
  headers.forEach((header, idx) => {
    doc.text(header, headerX, y + 5.5);
    headerX += columnWidths[idx] ?? 0;
  });

  y += 10;
  doc.setTextColor(...MOBILE_COLORS.text);

  rows.forEach((row, index) => {
    y = mobileAddPageIfNeeded(doc, y, 8);
    const rowFill =
      index % 2 === 0
        ? MOBILE_BACKGROUNDS.neutral
        : ([255, 255, 255] as [number, number, number]);
    doc.setFillColor(...rowFill);
    doc.roundedRect(MOBILE_PAGE.marginX, y - 4.5, totalWidth, 7, 1, 1, "F");

    let cellX = MOBILE_PAGE.marginX + 3;
    setMobileFont(doc, MOBILE_FONTS.body, "bold");
    doc.text(sanitizePdfText(row.metric), cellX, y);

    setMobileFont(doc, MOBILE_FONTS.body);
    cellX += columnWidths[0] ?? 0;
    doc.text(sanitizePdfText(row.current), cellX, y);

    cellX += columnWidths[1] ?? 0;
    if (row.changeValue !== null) {
      const color =
        row.changeValue > 0
          ? MOBILE_COLORS.good
          : row.changeValue < 0
            ? MOBILE_COLORS.bad
            : MOBILE_COLORS.muted;
      doc.setTextColor(...color);
      const trendIcon =
        row.trend === "up" ? "+" : row.trend === "down" ? "-" : "=";
      doc.text(`${sanitizePdfText(row.change)} ${trendIcon}`, cellX, y);
      doc.setTextColor(...MOBILE_COLORS.text);
    } else {
      doc.text("-", cellX, y);
    }

    y += 8;
  });

  return y + 2;
}

export async function drawMobileHeaderBand(
  doc: jsPDF,
  report: {
    client_name: string;
    period_label?: string;
    period_dates?: { current: string; previous: string };
  },
  brandPrimaryColor?: string | null
): Promise<void> {
  const actualBrandColor = brandPrimaryColor
    ? hexToRgb(brandPrimaryColor)
    : MOBILE_COLORS.primary;

  doc.setFillColor(...actualBrandColor);
  doc.rect(0, 0, MOBILE_PAGE.width, 28, "F");

  doc.setTextColor(255, 255, 255);
  setMobileFont(doc, MOBILE_FONTS.h1, "bold");
  doc.text("FunnelLift Report", MOBILE_PAGE.width / 2, 12, { align: "center" });

  setMobileFont(doc, MOBILE_FONTS.body);
  const subtitle = `${report.client_name}`;
  doc.text(subtitle, MOBILE_PAGE.width / 2, 19, { align: "center" });

  if (report.period_label) {
    setMobileFont(doc, MOBILE_FONTS.small);
    doc.text(report.period_label, MOBILE_PAGE.width / 2, 24, {
      align: "center",
    });
  }

  doc.setTextColor(...MOBILE_COLORS.text);
}

/**
 * Draw QR code section linking to full web report
 * Uses a stylized placeholder design (actual QR would need a library like qrcode)
 */
export function drawQrCodeSection(
  doc: jsPDF,
  y: number,
  webReportUrl: string
): number {
  y = mobileAddPageIfNeeded(doc, y, 45);

  const boxWidth = MOBILE_PAGE.width - MOBILE_PAGE.marginX * 2;

  doc.setFillColor(...MOBILE_BACKGROUNDS.neutral);
  doc.roundedRect(MOBILE_PAGE.marginX, y, boxWidth, 40, 3, 3, "F");

  setMobileFont(doc, MOBILE_FONTS.h3, "bold");
  doc.setTextColor(...MOBILE_COLORS.primary);
  doc.text("View Full Interactive Report", MOBILE_PAGE.width / 2, y + 8, {
    align: "center",
  });

  setMobileFont(doc, MOBILE_FONTS.small);
  doc.setTextColor(...MOBILE_COLORS.muted);
  doc.text(
    "Scan QR code or visit the URL below for detailed charts",
    MOBILE_PAGE.width / 2,
    y + 14,
    { align: "center" }
  );

  // Draw a stylized QR placeholder
  const qrSize = 18;
  const qrX = MOBILE_PAGE.width / 2 - qrSize / 2;
  const qrY = y + 17;

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(qrX, qrY, qrSize, qrSize, 2, 2, "F");
  doc.setDrawColor(...MOBILE_COLORS.primary);
  doc.setLineWidth(0.5);
  doc.roundedRect(qrX, qrY, qrSize, qrSize, 2, 2, "S");

  // Draw simple QR-like pattern (decorative)
  doc.setFillColor(...MOBILE_COLORS.primary);
  const moduleSize = 2;
  const startQrX = qrX + 2;
  const startQrY = qrY + 2;

  // Corner patterns
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      if (row === 1 && col === 1) continue; // Skip center
      doc.rect(
        startQrX + col * moduleSize,
        startQrY + row * moduleSize,
        moduleSize,
        moduleSize,
        "F"
      );
    }
  }

  // Bottom right corner
  const brX = startQrX + 11;
  const brY = startQrY + 11;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      if (row === 1 && col === 1) continue;
      doc.rect(
        brX + col * moduleSize,
        brY + row * moduleSize,
        moduleSize,
        moduleSize,
        "F"
      );
    }
  }

  // Center icon
  setMobileFont(doc, 8, "bold");
  doc.setTextColor(...MOBILE_COLORS.primary);
  doc.text("FL", qrX + qrSize / 2, qrY + qrSize / 2 + 2, { align: "center" });

  // URL below QR
  setMobileFont(doc, MOBILE_FONTS.small);
  doc.setTextColor(...MOBILE_COLORS.info);
  const displayUrl =
    webReportUrl.length > 40
      ? webReportUrl.substring(0, 37) + "..."
      : webReportUrl;
  doc.text(displayUrl, MOBILE_PAGE.width / 2, y + 38, { align: "center" });

  doc.setTextColor(...MOBILE_COLORS.text);

  return y + 44;
}

export function applyMobileFooter(doc: jsPDF, tagline?: string): void {
  const totalPages = doc.getNumberOfPages();

  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    setMobileFont(doc, MOBILE_FONTS.small);
    doc.setTextColor(...MOBILE_COLORS.muted);

    const footerY = MOBILE_PAGE.height - 6;
    const tag = tagline ?? "FunnelLift - Mobile Report";
    doc.text(tag, MOBILE_PAGE.marginX, footerY);
    doc.text(
      `${page}/${totalPages}`,
      MOBILE_PAGE.width - MOBILE_PAGE.marginX,
      footerY,
      {
        align: "right",
      }
    );
  }
  doc.setTextColor(...MOBILE_COLORS.text);
}

export function drawMobileDivider(doc: jsPDF, y: number): number {
  doc.setDrawColor(...MOBILE_COLORS.light);
  doc.setLineWidth(0.3);
  doc.line(MOBILE_PAGE.marginX, y, MOBILE_PAGE.width - MOBILE_PAGE.marginX, y);
  return y + 3;
}
