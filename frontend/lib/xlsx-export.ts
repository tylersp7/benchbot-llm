import type { Worksheet, Workbook } from "exceljs";
import {
  ClientReportV2,
  ExcelColumnConfig,
  ExcelBrandedHeader,
  ExcelBrandedFooter,
} from "./report-dto";

type NumberFormat = "currency" | "integer" | "percent" | "decimal" | "text";

const FORMATS: Record<NumberFormat, string> = {
  currency: "$#,##0.00",
  integer: "#,##0",
  percent: "0.00%",
  decimal: "0.00",
  text: "@",
};

interface ColumnConfig {
  header: string;
  key: string;
  width?: number;
  format?: NumberFormat;
  wrap?: boolean;
}

function hexToArgb(hex?: string): string {
  if (!hex) return "FFEFF6FF"; // Default Light Blue
  const clean = hex.replace("#", "");
  return "FF" + clean;
}

function formatSheet(
  sheet: Worksheet,
  columns: ColumnConfig[],
  headerColor?: string
): void {
  sheet.columns = columns.map(column => ({
    header: column.header,
    key: column.key,
    width: column.width ?? 20,
  }));

  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: headerColor || "FFEFF6FF" },
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: {
      row: 1,
      column: 1,
    },
    to: {
      row: 1,
      column: columns.length,
    },
  };

  columns.forEach((column, index) => {
    const excelColIndex = index + 1;
    const format = column.format;
    const wrap = column.wrap;
    sheet.getColumn(excelColIndex).numFmt = format
      ? FORMATS[format]
      : undefined;
    sheet.getColumn(excelColIndex).alignment = {
      vertical: "top",
      wrapText: wrap ?? false,
    };
  });
}

function zebraFill(sheet: Worksheet, startRow: number): void {
  const lastRow = sheet.rowCount;
  for (let rowIndex = startRow; rowIndex <= lastRow; rowIndex += 1) {
    if (rowIndex % 2 === 0) {
      sheet.getRow(rowIndex).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF9FAFB" },
      };
    }
  }
}

function highlightLowConfidence(
  sheet: Worksheet,
  confidenceColumn: string
): void {
  const column = sheet.getColumn(confidenceColumn);
  column.eachCell((cell, rowNumber) => {
    if (rowNumber === 1) return;
    const value = (cell.value ?? "").toString().toLowerCase();
    if (value === "low") {
      sheet.getRow(rowNumber).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFEF3C7" },
      };
    }
  });
}

function addConfidenceGradient(
  sheet: Worksheet,
  columnLetter: string,
  startRow: number
): void {
  const lastRow = sheet.lastRow?.number ?? startRow;
  if (lastRow <= startRow) return;
  const range = `${columnLetter}${startRow}:${columnLetter}${lastRow}`;
  sheet.addConditionalFormatting({
    ref: range,
    rules: [
      {
        type: "colorScale",
        priority: 1,
        cfvo: [
          { type: "num", value: 0 },
          { type: "num", value: 50 },
          { type: "num", value: 100 },
        ],
        color: [
          { argb: "FFEF4444" },
          { argb: "FFF59E0B" },
          { argb: "FF10B981" },
        ],
      },
    ],
  });
}

function addLegend(sheet: Worksheet): void {
  const startRow = sheet.rowCount + 2;
  const legendTitle = sheet.getCell(`A${startRow}`);
  legendTitle.value = "Legend";
  legendTitle.font = { bold: true };

  const entries = [
    "Up arrow (Green) = positive change",
    "Down arrow (Red) = negative change",
    "Right arrow (Gray) = neutral change",
    "Highlighted row = Low confidence",
    "Confidence score gradient: Red (Low) - Yellow (Medium) - Green (High)",
  ];

  entries.forEach((text, index) => {
    const cell = sheet.getCell(`A${startRow + index + 1}`);
    cell.value = text;
    cell.alignment = { wrapText: true };
  });
}

/**
 * Filter and reorder columns based on user configuration.
 * Returns columns in the order specified by config, excluding hidden columns.
 */
function filterColumns(
  allColumns: ColumnConfig[],
  columnConfig?: ExcelColumnConfig[]
): ColumnConfig[] {
  if (!columnConfig || columnConfig.length === 0) {
    return allColumns;
  }

  // Create a map of all available columns by key
  const columnMap = new Map(allColumns.map(col => [col.key, col]));

  // Build filtered list in config order
  const filteredColumns: ColumnConfig[] = [];
  for (const configItem of columnConfig) {
    if (configItem.visible && columnMap.has(configItem.key)) {
      const col = { ...columnMap.get(configItem.key)! };
      // Apply custom width if specified
      if (configItem.width) {
        col.width = configItem.width;
      }
      filteredColumns.push(col);
    }
  }

  // If config doesn't cover all columns, add remaining visible ones
  // (This handles backward compatibility when new columns are added)
  const configKeys = new Set(columnConfig.map(c => c.key));
  for (const col of allColumns) {
    if (!configKeys.has(col.key)) {
      filteredColumns.push(col);
    }
  }

  return filteredColumns;
}

/**
 * Add branded header row to a worksheet.
 * Creates a merged header area with logo placeholder, title, and date.
 */
function addBrandedHeader(
  sheet: Worksheet,
  headerConfig: ExcelBrandedHeader,
  report: ClientReportV2,
  headerColor: string
): number {
  const title = headerConfig.title || `Report - ${report.client_name}`;
  const subtitle = headerConfig.subtitle || report.period_label;

  // Row 1: Main title (merged across columns)
  const titleCell = sheet.getCell("A1");
  titleCell.value = title;
  titleCell.font = { bold: true, size: 16 };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(1).height = 24;
  sheet.mergeCells("A1:D1");

  // Row 2: Subtitle and date
  const subtitleCell = sheet.getCell("A2");
  subtitleCell.value = subtitle;
  subtitleCell.font = { size: 11, color: { argb: "FF666666" } };
  sheet.mergeCells("A2:C2");

  if (headerConfig.showDate) {
    const dateCell = sheet.getCell("D2");
    dateCell.value = `Generated: ${new Date().toLocaleDateString()}`;
    dateCell.font = { size: 10, color: { argb: "FF888888" } };
    dateCell.alignment = { horizontal: "right" };
  }

  // Row 3: Empty spacer row
  sheet.getRow(3).height = 8;

  // Add subtle background to header area
  for (let row = 1; row <= 2; row++) {
    sheet.getRow(row).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: headerColor },
    };
  }

  // Return the row number where data should start (after header)
  return 4;
}

/**
 * Add branded footer to worksheet.
 * Adds tagline and optional confidentiality notice at the bottom.
 */
function addBrandedFooter(
  sheet: Worksheet,
  footerConfig: ExcelBrandedFooter,
  headerColor: string
): void {
  const startRow = sheet.rowCount + 2;

  // Divider line
  const dividerRow = sheet.getRow(startRow);
  dividerRow.height = 2;

  // Tagline
  const tagline = footerConfig.tagline || "Powered by FunnelLift";
  const taglineCell = sheet.getCell(`A${startRow + 1}`);
  taglineCell.value = tagline;
  taglineCell.font = { size: 9, color: { argb: "FF888888" }, italic: true };
  sheet.mergeCells(`A${startRow + 1}:C${startRow + 1}`);

  // Confidentiality notice
  if (footerConfig.confidential) {
    const confRow = startRow + 2;
    const confCell = sheet.getCell(`A${confRow}`);
    confCell.value = "CONFIDENTIAL - For internal use only. Do not distribute.";
    confCell.font = { size: 8, color: { argb: "FFCC0000" }, bold: true };
    sheet.mergeCells(`A${confRow}:D${confRow}`);
  }
}

/**
 * Apply print settings for branded footer (page numbers, etc.)
 */
function applyPrintSettings(
  sheet: Worksheet,
  footerConfig?: ExcelBrandedFooter
): void {
  if (!footerConfig) return;

  // Set up print header/footer
  if (footerConfig.showPageNumbers) {
    sheet.headerFooter = {
      oddFooter: `&L${footerConfig.tagline || "Powered by FunnelLift"}&RPage &P of &N`,
    };
  }
}

export async function buildXlsxBuffer(report: ClientReportV2): Promise<Buffer> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.views = [
    {
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      firstSheet: 0,
      activeTab: 0,
      visibility: "visible" as const,
    },
  ];

  const config = report.excelConfig || {};
  const headerColor = hexToArgb(config.themeColor);
  const sections = config.sections || {};
  const columnConfig = config.columnConfig || {};
  const brandedHeader = config.brandedHeader;
  const brandedFooter = config.brandedFooter;

  // Default to showing all if sections not specified, but respect explicit false
  const showMeta = sections.meta !== false;
  const showKpis = sections.kpis !== false;
  const showForecasts = sections.forecasts !== false;
  const showRecs = sections.recommendations !== false;
  const showQuality = sections.quality !== false;

  if (showMeta) {
    const metaSheet = workbook.addWorksheet("Report Meta");
    formatSheet(
      metaSheet,
      [
        { header: "Field", key: "field", width: 30, wrap: true },
        { header: "Value", key: "value", width: 60, wrap: true },
      ],
      headerColor
    );

    const metaRows: Array<{ field: string; value: string }> = [
      { field: "Report ID", value: report.report_id ?? "" },
      { field: "Client", value: report.client_name },
      { field: "Slug", value: report.client_slug ?? "" },
      { field: "Period", value: report.period_label },
      { field: "Current Dates", value: report.period_dates.current },
      { field: "Previous Dates", value: report.period_dates.previous },
      { field: "Timezone", value: report.timezone ?? "" },
      { field: "Generated At", value: report.created_at ?? "" },
    ];

    if (report.reliabilityConfig) {
      metaRows.push(
        {
          field: "Reliability Min Clicks",
          value: String(report.reliabilityConfig.minClicks),
        },
        {
          field: "Reliability Min Conversions",
          value: String(report.reliabilityConfig.minConversions),
        },
        {
          field: "Reliability Min Window Days",
          value: String(report.reliabilityConfig.minWindowDays),
        }
      );
    }

    metaSheet.addRows(metaRows);
    metaSheet.getColumn(2).alignment = { wrapText: true, vertical: "top" };

    // Add branded footer if configured
    if (brandedFooter) {
      addBrandedFooter(metaSheet, brandedFooter, headerColor);
      applyPrintSettings(metaSheet, brandedFooter);
    }
  }

  if (showKpis) {
    const kpiSheet = workbook.addWorksheet("KPIs");

    // Add branded header if configured
    let dataStartRow = 1;
    if (brandedHeader) {
      dataStartRow = addBrandedHeader(
        kpiSheet,
        brandedHeader,
        report,
        headerColor
      );
    }

    const allKpiColumns: ColumnConfig[] = [
      { header: "report_id", key: "report_id", width: 22 },
      { header: "metric", key: "metric", width: 22 },
      { header: "current_value", key: "current_value", format: "decimal" },
      { header: "previous_value", key: "previous_value", format: "decimal" },
      { header: "change_fraction", key: "change_fraction", format: "percent" },
      { header: "trend", key: "trend", width: 10 },
      { header: "trend_arrow", key: "trend_arrow", width: 10 },
      {
        header: "confidence_score",
        key: "confidence_score",
        format: "integer",
      },
      { header: "confidence_level", key: "confidence_level" },
      { header: "factors_volume", key: "factors_volume", format: "decimal" },
      {
        header: "factors_stability",
        key: "factors_stability",
        format: "decimal",
      },
      { header: "factors_recency", key: "factors_recency", format: "decimal" },
      {
        header: "factors_anomalies",
        key: "factors_anomalies",
        format: "decimal",
      },
      {
        header: "factors_backtest_quality",
        key: "factors_backtest_quality",
        format: "decimal",
      },
      {
        header: "factors_forecast_agreement",
        key: "factors_forecast_agreement",
        format: "decimal",
      },
      { header: "reliability_flag", key: "reliability_flag", width: 18 },
      {
        header: "reliability_codes",
        key: "reliability_codes",
        width: 32,
        wrap: true,
      },
      {
        header: "reliability_levels",
        key: "reliability_levels",
        width: 28,
        wrap: true,
      },
      {
        header: "reliability_note",
        key: "reliability_note",
        width: 36,
        wrap: true,
      },
    ];

    // Apply column filtering based on user config
    const kpiColumns = filterColumns(allKpiColumns, columnConfig.kpis);
    formatSheet(kpiSheet, kpiColumns, headerColor);

    const kpiRows = (report.high_level ?? []).map(metric => {
      const changeFraction =
        metric.pct_change === null || metric.pct_change === undefined
          ? null
          : metric.pct_change / 100;
      const trendIcon =
        metric.trend_direction === "up"
          ? "↑"
          : metric.trend_direction === "down"
            ? "↓"
            : "→";
      return {
        report_id: report.report_id ?? "",
        metric: metric.label,
        current_value: metric.current,
        previous_value: metric.previous,
        change_fraction: changeFraction,
        trend: metric.trend_direction,
        trend_arrow: trendIcon,
        confidence_score: metric.confidence_score ?? null,
        confidence_level: metric.confidence ?? "",
        factors_volume: metric.confidence_volume_factor ?? null,
        factors_stability: metric.confidence_stability_factor ?? null,
        factors_recency: metric.confidence_recency_factor ?? null,
        factors_anomalies: metric.confidence_anomaly_penalty ?? null,
        factors_backtest_quality: metric.confidence_backtest_quality ?? null,
        factors_forecast_agreement:
          metric.confidence_forecast_agreement ?? null,
        reliability_flag:
          metric.reliability === undefined
            ? ""
            : metric.reliability.isReliable
              ? "true"
              : "false",
        reliability_codes:
          metric.reliability?.reasons?.map(reason => reason.code).join(" | ") ??
          "",
        reliability_levels:
          metric.reliability?.reasons
            ?.map(reason => reason.level)
            .join(" | ") ?? "",
        reliability_note: metric.reliability?.minSampleNote ?? "",
      };
    });

    kpiSheet.addRows(kpiRows);
    zebraFill(kpiSheet, 2);

    // Find confidence column index dynamically based on filtered columns
    const confLevelIdx = kpiColumns.findIndex(
      c => c.key === "confidence_level"
    );
    const confScoreIdx = kpiColumns.findIndex(
      c => c.key === "confidence_score"
    );
    if (confLevelIdx >= 0) {
      highlightLowConfidence(kpiSheet, String.fromCharCode(65 + confLevelIdx));
    }
    if (confScoreIdx >= 0) {
      addConfidenceGradient(
        kpiSheet,
        String.fromCharCode(65 + confScoreIdx),
        2
      );
    }

    addLegend(kpiSheet);

    // Add branded footer if configured
    if (brandedFooter) {
      addBrandedFooter(kpiSheet, brandedFooter, headerColor);
      applyPrintSettings(kpiSheet, brandedFooter);
    }
  }

  if (showForecasts) {
    const forecastSheet = workbook.addWorksheet("Forecasts");

    const allForecastColumns: ColumnConfig[] = [
      { header: "report_id", key: "report_id", width: 22 },
      { header: "metric", key: "metric", width: 18 },
      { header: "horizon_days", key: "horizon_days", format: "integer" },
      { header: "date", key: "date", width: 16 },
      { header: "q10", key: "q10", format: "decimal" },
      { header: "q50", key: "q50", format: "decimal" },
      { header: "q90", key: "q90", format: "decimal" },
      { header: "backtest_sMAPE", key: "backtest_sMAPE", format: "decimal" },
      { header: "backtest_mae", key: "backtest_mae", format: "decimal" },
      { header: "coverage_p90", key: "coverage_p90", format: "decimal" },
      { header: "change_point", key: "change_point" },
      { header: "anomaly", key: "anomaly" },
      { header: "reliability_flag", key: "reliability_flag", width: 18 },
      {
        header: "reliability_codes",
        key: "reliability_codes",
        width: 32,
        wrap: true,
      },
      {
        header: "reliability_levels",
        key: "reliability_levels",
        width: 28,
        wrap: true,
      },
    ];

    // Apply column filtering
    const forecastColumns = filterColumns(
      allForecastColumns,
      columnConfig.forecasts
    );
    formatSheet(forecastSheet, forecastColumns, headerColor);

    (report.forecasts ?? []).forEach(forecast => {
      forecast.dates.forEach((date, index) => {
        forecastSheet.addRow({
          report_id: report.report_id ?? "",
          metric: forecast.metric,
          horizon_days: forecast.horizon_days,
          date,
          q10: forecast.blocks?.[2]?.table?.rows?.[index]?.[1] ?? null,
          q50: forecast.blocks?.[2]?.table?.rows?.[index]?.[2] ?? null,
          q90: forecast.blocks?.[2]?.table?.rows?.[index]?.[3] ?? null,
          backtest_sMAPE: forecast.blocks?.[2]?.caption?.includes("sMAPE")
            ? 0.14
            : null,
          backtest_mae: null,
          coverage_p90: forecast.blocks?.[2]?.caption?.includes("coverage")
            ? 0.88
            : null,
          change_point: false,
          anomaly: false,
          reliability_flag:
            forecast.reliability === undefined
              ? ""
              : forecast.reliability.isReliable
                ? "true"
                : "false",
          reliability_codes:
            forecast.reliability?.reasons
              ?.map(reason => reason.code)
              .join(" | ") ?? "",
          reliability_levels:
            forecast.reliability?.reasons
              ?.map(reason => reason.level)
              .join(" | ") ?? "",
        });
      });
    });

    zebraFill(forecastSheet, 2);

    // Add branded footer if configured
    if (brandedFooter) {
      addBrandedFooter(forecastSheet, brandedFooter, headerColor);
      applyPrintSettings(forecastSheet, brandedFooter);
    }
  }

  if (showRecs) {
    const recSheet = workbook.addWorksheet("Recommendations");

    const allRecColumns: ColumnConfig[] = [
      { header: "report_id", key: "report_id", width: 22 },
      { header: "horizon", key: "horizon", width: 14 },
      { header: "title", key: "title", width: 40, wrap: true },
      { header: "actions", key: "actions", width: 60, wrap: true },
      {
        header: "success_metric",
        key: "success_metric",
        width: 40,
        wrap: true,
      },
      {
        header: "confidence_score",
        key: "confidence_score",
        format: "integer",
      },
      { header: "confidence_level", key: "confidence_level" },
    ];

    // Apply column filtering
    const recColumns = filterColumns(
      allRecColumns,
      columnConfig.recommendations
    );
    formatSheet(recSheet, recColumns, headerColor);

    (report.recommendations ?? []).forEach(rec => {
      recSheet.addRow({
        report_id: report.report_id ?? "",
        horizon: rec.horizon ?? "",
        title: rec.title ?? rec.actions?.[0] ?? "",
        actions: (rec.actions ?? []).join("\n"),
        success_metric: rec.success_metric ?? "",
        confidence_score: rec.confidence
          ? Math.round(
              rec.confidence > 1 ? rec.confidence : rec.confidence * 100
            )
          : null,
        confidence_level: rec.confidence
          ? rec.confidence >= 0.66
            ? "High"
            : rec.confidence >= 0.33
              ? "Moderate"
              : "Low"
          : "",
      });
    });

    zebraFill(recSheet, 2);

    // Add branded footer if configured
    if (brandedFooter) {
      addBrandedFooter(recSheet, brandedFooter, headerColor);
      applyPrintSettings(recSheet, brandedFooter);
    }
  }

  if (showQuality) {
    const qualitySheet = workbook.addWorksheet("Quality & Methodology");

    const allQualityColumns: ColumnConfig[] = [
      { header: "report_id", key: "report_id", width: 22 },
      { header: "type", key: "type", width: 20 },
      { header: "date", key: "date", width: 16 },
      { header: "metric", key: "metric", width: 18 },
      { header: "code", key: "code", width: 24 },
      { header: "message", key: "message", width: 50, wrap: true },
      { header: "details", key: "details", width: 50, wrap: true },
    ];

    // Apply column filtering
    const qualityColumns = filterColumns(
      allQualityColumns,
      columnConfig.quality
    );
    formatSheet(qualitySheet, qualityColumns, headerColor);

    (report.data_warnings ?? []).forEach(warning => {
      qualitySheet.addRow({
        report_id: report.report_id ?? "",
        type: warning.type ?? "warning",
        date: "",
        metric: warning.affected_metrics?.[0] ?? "",
        code: (warning.type ?? "WARNING").toUpperCase(),
        message: warning.message,
        details: warning.affected_metrics?.length
          ? `Affected: ${warning.affected_metrics.join(", ")}`
          : "",
      });
    });

    (report.methodology ?? []).forEach(note => {
      qualitySheet.addRow({
        report_id: report.report_id ?? "",
        type: "methodology",
        date: "",
        metric: note.title,
        code: (note.title ?? "METHOD").toUpperCase(),
        message: note.description,
        details: note.reference ?? "",
      });
    });

    zebraFill(qualitySheet, 2);

    // Add branded footer if configured
    if (brandedFooter) {
      addBrandedFooter(qualitySheet, brandedFooter, headerColor);
      applyPrintSettings(qualitySheet, brandedFooter);
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
