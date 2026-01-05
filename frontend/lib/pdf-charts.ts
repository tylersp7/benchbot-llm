import jsPDF from "jspdf";
import { PAGE, COLORS, FONTS, setFont, addPageIfNeeded } from "./pdf-layout";

/**
 * Enhanced PDF Utilities for Charts, Graphs, and Visual Elements
 * Extends pdf-layout.ts with advanced visualization capabilities
 */

interface ChartDataPoint {
  label: string;
  value: number;
  color?: [number, number, number];
}

interface LineChartOptions {
  title: string;
  data: Array<{ x: string; y: number }>;
  startY: number;
  height?: number;
  width?: number;
  color?: [number, number, number];
  showGrid?: boolean;
  showLabels?: boolean;
}

/**
 * Render a line chart in the PDF
 */
export function renderLineChart(doc: jsPDF, options: LineChartOptions): number {
  const {
    title,
    data,
    startY,
    height = 60,
    width = PAGE.width - PAGE.marginX * 2,
    color = COLORS.primary,
    showGrid = true,
    showLabels = true,
  } = options;

  let y = addPageIfNeeded(doc, startY, height + 20);

  // Draw title
  setFont(doc, FONTS.h3, "bold");
  doc.text(title, PAGE.marginX, y);
  y += 8;

  const chartX = PAGE.marginX;
  const chartY = y;
  const chartWidth = width;
  const chartHeight = height;

  // Draw chart background
  doc.setFillColor(250, 250, 250);
  doc.rect(chartX, chartY, chartWidth, chartHeight, "F");

  // Calculate data bounds
  const values = data.map(d => d.y);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const valueRange = maxValue - minValue || 1;

  // Draw grid lines
  if (showGrid) {
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.2);

    // Horizontal grid lines
    for (let i = 0; i <= 4; i++) {
      const gridY = chartY + (chartHeight / 4) * i;
      doc.line(chartX, gridY, chartX + chartWidth, gridY);

      // Grid labels
      if (showLabels) {
        const gridValue = maxValue - (valueRange / 4) * i;
        setFont(doc, FONTS.small);
        doc.setTextColor(...COLORS.muted);
        doc.text(gridValue.toFixed(0), chartX - 5, gridY + 1, {
          align: "right",
        });
      }
    }
  }

  // Draw data line
  doc.setDrawColor(...color);
  doc.setLineWidth(1.5);

  const stepX = chartWidth / (data.length - 1 || 1);

  data.forEach((point, index) => {
    const x = chartX + stepX * index;
    const normalizedValue = (point.y - minValue) / valueRange;
    const pointY = chartY + chartHeight - normalizedValue * chartHeight;

    // Draw line segment
    if (index > 0) {
      const prevPoint = data[index - 1];
      if (prevPoint) {
        const prevX = chartX + stepX * (index - 1);
        const prevNormalized = (prevPoint.y - minValue) / valueRange;
        const prevY = chartY + chartHeight - prevNormalized * chartHeight;
        doc.line(prevX, prevY, x, pointY);
      }
    }

    // Draw data point
    doc.setFillColor(...color);
    doc.circle(x, pointY, 1.5, "F");
  });

  // Draw x-axis labels
  if (showLabels) {
    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.text);
    const labelInterval = Math.ceil(data.length / 6); // Show max 6 labels

    data.forEach((point, index) => {
      if (index % labelInterval === 0 || index === data.length - 1) {
        const x = chartX + stepX * index;
        doc.text(point.x, x, chartY + chartHeight + 5, { align: "center" });
      }
    });
  }

  // Reset drawing color
  doc.setDrawColor(0, 0, 0);
  doc.setTextColor(...COLORS.text);

  return y + chartHeight + 15;
}

interface BarChartOptions {
  title: string;
  data: ChartDataPoint[];
  startY: number;
  height?: number;
  width?: number;
  horizontal?: boolean;
  showValues?: boolean;
}

/**
 * Render a bar chart in the PDF
 */
export function renderBarChart(doc: jsPDF, options: BarChartOptions): number {
  const {
    title,
    data,
    startY,
    height = 50,
    width = PAGE.width - PAGE.marginX * 2,
    horizontal = false,
    showValues = true,
  } = options;

  let y = addPageIfNeeded(doc, startY, height + 30);

  // Draw title
  setFont(doc, FONTS.h3, "bold");
  doc.text(title, PAGE.marginX, y);
  y += 8;

  const chartX = PAGE.marginX;
  const chartY = y;
  const chartWidth = width;
  const chartHeight = height;

  const maxValue = Math.max(...data.map(d => d.value));

  if (horizontal) {
    // Horizontal bar chart
    const barHeight = chartHeight / data.length;
    const barPadding = barHeight * 0.2;

    data.forEach((point, index) => {
      const barY = chartY + index * barHeight + barPadding / 2;
      const barWidth = (point.value / maxValue) * (chartWidth * 0.7);
      const color = point.color || COLORS.primary;

      // Draw bar
      doc.setFillColor(...color);
      doc.rect(
        chartX + chartWidth * 0.25,
        barY,
        barWidth,
        barHeight - barPadding,
        "F"
      );

      // Draw label
      setFont(doc, FONTS.small);
      doc.setTextColor(...COLORS.text);
      doc.text(point.label, chartX, barY + (barHeight - barPadding) / 2 + 1);

      // Draw value
      if (showValues) {
        doc.text(
          point.value.toLocaleString(),
          chartX + chartWidth * 0.25 + barWidth + 3,
          barY + (barHeight - barPadding) / 2 + 1
        );
      }
    });
  } else {
    // Vertical bar chart
    const barWidth = chartWidth / data.length;
    const barPadding = barWidth * 0.2;

    data.forEach((point, index) => {
      const barX = chartX + index * barWidth + barPadding / 2;
      const barHeight = (point.value / maxValue) * chartHeight;
      const color = point.color || COLORS.primary;

      // Draw bar
      doc.setFillColor(...color);
      doc.rect(
        barX,
        chartY + chartHeight - barHeight,
        barWidth - barPadding,
        barHeight,
        "F"
      );

      // Draw label
      setFont(doc, FONTS.small);
      doc.setTextColor(...COLORS.text);
      const labelX = barX + (barWidth - barPadding) / 2;
      doc.text(point.label, labelX, chartY + chartHeight + 5, {
        align: "center",
        maxWidth: barWidth - barPadding,
      });

      // Draw value
      if (showValues) {
        doc.text(
          point.value.toLocaleString(),
          labelX,
          chartY + chartHeight - barHeight - 2,
          { align: "center" }
        );
      }
    });
  }

  doc.setTextColor(...COLORS.text);
  return y + chartHeight + 15;
}

interface PieChartOptions {
  title: string;
  data: ChartDataPoint[];
  startY: number;
  radius?: number;
  showLegend?: boolean;
  showPercentages?: boolean;
}

/**
 * Render a pie chart in the PDF
 */
export function renderPieChart(doc: jsPDF, options: PieChartOptions): number {
  const {
    title,
    data,
    startY,
    radius = 25,
    showLegend = true,
    showPercentages = true,
  } = options;

  let y = addPageIfNeeded(doc, startY, radius * 2 + 30);

  // Draw title
  setFont(doc, FONTS.h3, "bold");
  doc.text(title, PAGE.marginX, y);
  y += 8;

  const centerX = PAGE.width / 2;
  const centerY = y + radius + 5;

  const total = data.reduce((sum, d) => sum + d.value, 0);
  let currentAngle = -Math.PI / 2; // Start at top

  // Default colors if not provided
  const defaultColors: [number, number, number][] = [
    COLORS.primary,
    COLORS.info,
    COLORS.good,
    COLORS.warning,
    [168, 85, 247], // purple
    [236, 72, 153], // pink
  ];

  // Draw pie slices
  data.forEach((point, index) => {
    const sliceAngle = (point.value / total) * 2 * Math.PI;
    const color = point.color || defaultColors[index % defaultColors.length];

    if (color) {
      doc.setFillColor(...color);
    }

    // Calculate slice points
    const startAngle = currentAngle;
    const endAngle = currentAngle + sliceAngle;

    // Draw slice (approximated with lines)
    if (color) {
      doc.setDrawColor(...color);
    }
    doc.setLineWidth(0.5);

    const segments = 20;
    const angleStep = sliceAngle / segments;

    for (let i = 0; i <= segments; i++) {
      const angle = startAngle + angleStep * i;
      const x = centerX + radius * Math.cos(angle);
      const y = centerY + radius * Math.sin(angle);

      if (i === 0) {
        doc.line(centerX, centerY, x, y);
      } else {
        const prevAngle = startAngle + angleStep * (i - 1);
        const prevX = centerX + radius * Math.cos(prevAngle);
        const prevY = centerY + radius * Math.sin(prevAngle);
        doc.line(prevX, prevY, x, y);
      }
    }
    doc.line(
      centerX + radius * Math.cos(endAngle),
      centerY + radius * Math.sin(endAngle),
      centerX,
      centerY
    );

    // Draw percentage label on slice
    if (showPercentages && point.value > 0) {
      const midAngle = currentAngle + sliceAngle / 2;
      const labelRadius = radius * 0.65;
      const labelX = centerX + labelRadius * Math.cos(midAngle);
      const labelY = centerY + labelRadius * Math.sin(midAngle);

      const percentage = ((point.value / total) * 100).toFixed(1);
      setFont(doc, FONTS.small, "bold");
      doc.setTextColor(255, 255, 255);
      doc.text(`${percentage}%`, labelX, labelY, { align: "center" });
    }

    currentAngle = endAngle;
  });

  // Draw legend
  if (showLegend) {
    const legendX = PAGE.marginX;
    let legendY = centerY + radius + 10;

    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.text);

    data.forEach((point, index) => {
      const color = point.color || defaultColors[index % defaultColors.length];

      // Draw color box
      if (color) {
        doc.setFillColor(...color);
      }
      doc.rect(legendX, legendY - 3, 4, 4, "F");

      // Draw label and value
      const percentage = ((point.value / total) * 100).toFixed(1);
      doc.text(
        `${point.label}: ${point.value.toLocaleString()} (${percentage}%)`,
        legendX + 6,
        legendY
      );

      legendY += 5;
    });

    y = legendY + 5;
  } else {
    y = centerY + radius + 10;
  }

  doc.setTextColor(...COLORS.text);
  return y;
}

interface KPICardOptions {
  label: string;
  value: string | number;
  change?: number;
  startY: number;
  startX?: number;
  width?: number;
  color?: [number, number, number];
}

/**
 * Render a KPI card with value and optional change indicator
 */
export function renderKPICard(doc: jsPDF, options: KPICardOptions): number {
  const {
    label,
    value,
    change,
    startY,
    startX = PAGE.marginX,
    width = 45,
    color = COLORS.primary,
  } = options;

  const height = 25;
  let y = startY;

  // Draw card background
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(...color);
  doc.setLineWidth(0.5);
  doc.rect(startX, y, width, height, "FD");

  // Draw color accent bar
  doc.setFillColor(...color);
  doc.rect(startX, y, 2, height, "F");

  // Draw label
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text(label, startX + 5, y + 6);

  // Draw value
  setFont(doc, FONTS.h2, "bold");
  doc.setTextColor(...COLORS.text);
  const valueText = typeof value === "number" ? value.toLocaleString() : value;
  doc.text(valueText, startX + 5, y + 15);

  // Draw change indicator
  if (change !== undefined) {
    const changeColor = change >= 0 ? COLORS.good : COLORS.bad;
    const changeSymbol = change >= 0 ? "↑" : "↓";

    setFont(doc, FONTS.small);
    doc.setTextColor(...changeColor);
    doc.text(
      `${changeSymbol} ${Math.abs(change).toFixed(1)}%`,
      startX + 5,
      y + 21
    );
  }

  doc.setTextColor(...COLORS.text);
  return y + height;
}

/**
 * Render a grid of KPI cards
 */
export function renderKPIGrid(
  doc: jsPDF,
  kpis: Omit<KPICardOptions, "startY" | "startX">[],
  startY: number,
  columns: number = 3
): number {
  const cardWidth =
    (PAGE.width - PAGE.marginX * 2 - (columns - 1) * 5) / columns;
  const rowHeight = 30;

  let y = startY;

  kpis.forEach((kpi, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;

    if (col === 0 && index > 0) {
      y = addPageIfNeeded(doc, y, rowHeight);
    }

    const x = PAGE.marginX + col * (cardWidth + 5);
    const cardY = startY + row * rowHeight;

    renderKPICard(doc, {
      ...kpi,
      startX: x,
      startY: cardY,
      width: cardWidth,
    });
  });

  const totalRows = Math.ceil(kpis.length / columns);
  return startY + totalRows * rowHeight + 5;
}

export type {
  ChartDataPoint,
  LineChartOptions,
  BarChartOptions,
  PieChartOptions,
  KPICardOptions,
};
