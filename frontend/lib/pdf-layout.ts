import jsPDF from "jspdf";

export const PAGE = {
  width: 210,
  height: 297,
  marginX: 20,
  marginY: 20,
};

export const COLORS = {
  primary: [79, 70, 229] as [number, number, number],
  text: [31, 41, 55] as [number, number, number],
  muted: [107, 114, 128] as [number, number, number],
  light: [229, 231, 235] as [number, number, number],
  good: [16, 185, 129] as [number, number, number],
  bad: [239, 68, 68] as [number, number, number],
  warning: [217, 119, 6] as [number, number, number],
};

export const FONTS = {
  h1: 24,
  h2: 16,
  h3: 13,
  body: 11,
  small: 9,
};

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
  doc.setFontSize(FONTS.h2);
  doc.setFont(undefined, "bold");
  if (options?.color) {
    doc.setTextColor(...options.color);
  }
  doc.text(title, PAGE.marginX, y);

  doc.setTextColor(...COLORS.text);
  if (options?.subtitle) {
    doc.setFontSize(FONTS.body);
    doc.setFont(undefined, "normal");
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
  doc.setFontSize(FONTS.body);
  doc.setFont(undefined, "normal");

  bullets.forEach(bullet => {
    y = addPageIfNeeded(doc, y, 10);
    const lines = doc.splitTextToSize(`• ${bullet}`, PAGE.width - PAGE.marginX * 2);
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
    doc.setFont(undefined, "bold");
    doc.setFontSize(FONTS.body);

    const baseline = y + headerHeight - 2;
    doc.rect(PAGE.marginX, y, availableWidth, headerHeight, "F");

    let headerX = PAGE.marginX;
    columns.forEach((column, index) => {
      const align = column.align ?? "left";
      const textX =
        align === "right"
          ? headerX + columnWidths[index] - 2
          : align === "center"
            ? headerX + columnWidths[index] / 2
            : headerX + 2;
      doc.text(column.label, textX, baseline, { align });
      headerX += columnWidths[index];
    });

    doc.setFont(undefined, "normal");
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
      const width = columnWidths[colIndex];
      const align = column.align ?? "left";
      const text = typeof cell === "number" ? cell.toLocaleString() : String(cell);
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

export function drawHeaderBand(
  doc: jsPDF,
  report: { client_name: string; period_label?: string; period_dates?: { current: string; previous: string } },
  brandColor: [number, number, number]
) {
  doc.setFillColor(...brandColor);
  doc.rect(0, 0, PAGE.width, 38, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(FONTS.h1);
  doc.setFont(undefined, "bold");
  doc.text("BenchBot Performance Report", PAGE.width / 2, 16, { align: "center" });

  doc.setFontSize(FONTS.body);
  doc.setFont(undefined, "normal");
  const subtitle = `${report.client_name} • ${report.period_label ?? ""}`;
  doc.text(subtitle, PAGE.width / 2, 26, { align: "center" });

  if (report.period_dates?.current) {
    doc.setFontSize(FONTS.small);
    doc.text(
      `Current: ${report.period_dates.current} | Previous: ${report.period_dates.previous ?? "n/a"}`,
      PAGE.width / 2,
      32,
      { align: "center" }
    );
  }

  doc.setTextColor(...COLORS.text);
}

export function applyFooter(doc: jsPDF, tagline?: string) {
  const totalPages = doc.getNumberOfPages();

  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setFontSize(FONTS.small);
    doc.setFont(undefined, "normal");
    doc.setTextColor(...COLORS.muted);

    const footerY = PAGE.height - 10;
    const tag = tagline ?? "BenchBot • Data-driven marketing intelligence";
    doc.text(tag, PAGE.marginX, footerY);
    doc.text(`Page ${page} / ${totalPages}`, PAGE.width - PAGE.marginX, footerY, {
      align: "right",
    });
  }
  doc.setTextColor(...COLORS.text);
}

export function drawDivider(doc: jsPDF, y: number): number {
  doc.setDrawColor(...COLORS.light);
  doc.setLineWidth(0.4);
  doc.line(PAGE.marginX, y, PAGE.width - PAGE.marginX, y);
  return y + 4;
}
