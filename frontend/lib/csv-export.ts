import JSZip from "jszip";
import { ClientReportV2, MetricEntry } from "./report-dto";

type CsvPrimitive = string | number | boolean | null | undefined;

export interface CsvArtifact {
  name: string;
  rows: CsvPrimitive[][];
}

const KPI_ORDER = [
  "Spend",
  "Impressions",
  "Clicks",
  "Leads",
  "Conversions",
  "CTR",
  "CVR",
  "CPC",
  "CPL",
  "CPM",
];

function toBooleanString(value: boolean): string {
  return value ? "true" : "false";
}

function toClientSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "client"
  );
}

function coerceIsoTimestamp(value?: string): string | undefined {
  if (!value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return value;
  }
  const trimmed = value.replace(/^Last updated:\s*/i, "").trim();
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return undefined;
  }
  return new Date(parsed).toISOString();
}

function parseDateRange(range?: string): { start?: string; end?: string } {
  if (!range) return {};

  const result: { start?: string; end?: string } = {};
  const parts = range.split("to").map(part => part.trim());

  if (parts.length === 2) {
    const start = sanitizeDate(parts[0]);
    const end = sanitizeDate(parts[1]);
    if (start) result.start = start;
    if (end) result.end = end;
    return result;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(range.trim())) {
    const date = sanitizeDate(range.trim());
    if (date) {
      result.start = date;
      result.end = date;
    }
    return result;
  }

  return result;
}

function sanitizeDate(value?: string): string | undefined {
  if (!value) return undefined;
  const match = value.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : undefined;
}

function addDays(base: string | undefined, offset: number): string | undefined {
  if (!base) return undefined;
  const parsed = Date.parse(base);
  if (Number.isNaN(parsed)) return undefined;
  const future = new Date(parsed);
  future.setUTCDate(future.getUTCDate() + offset);
  return future.toISOString().slice(0, 10);
}

function normalizeConfidenceScore(value?: number): number | "" {
  if (value === undefined || value === null || Number.isNaN(value)) return "";
  const normalized = value > 1 ? value : value * 100;
  return Math.round(normalized);
}

function confidenceLevelToLabel(level?: string): string {
  if (!level) return "";
  const normalized = level.toLowerCase();
  if (normalized === "high") return "High";
  if (normalized === "medium") return "Moderate";
  if (normalized === "low") return "Low";
  return normalized;
}

function formatFactor(value?: number): number | "" {
  if (value === undefined || value === null || Number.isNaN(value)) return "";
  return Number(value.toFixed(3));
}

export function formatRaw(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "";
  }
  return String(Number(value));
}

export function toCsv(rows: CsvPrimitive[][]): string {
  return (
    rows
      .map(row =>
        row
          .map(cell => {
            if (cell === null || cell === undefined) return "";
            if (typeof cell === "boolean") return cell ? "true" : "false";
            const str = String(cell);
            return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
          })
          .join(",")
      )
      .join("\n") + "\n"
  );
}

function buildMetaRows(report: ClientReportV2): CsvPrimitive[][] {
  const { current: currentRange, previous: previousRange } =
    report.period_dates || { current: "", previous: "" };
  const currentDates = parseDateRange(currentRange);
  const previousDates = parseDateRange(previousRange);

  const createdAt =
    coerceIsoTimestamp(report.created_at) ||
    coerceIsoTimestamp(report.data_freshness) ||
    "";

  return [
    [
      "report_id",
      "client_name",
      "client_slug",
      "created_at",
      "timezone",
      "period_label",
      "week_start",
      "week_end",
      "has_forecasts",
      "notes_present",
      "reliability_min_clicks",
      "reliability_min_conversions",
      "reliability_min_window_days",
    ],
    [
      report.report_id ?? "",
      report.client_name ?? "",
      report.client_slug || toClientSlug(report.client_name ?? "client"),
      createdAt,
      report.timezone ?? "",
      report.period_label ?? "",
      previousDates.start ?? "",
      currentDates.end ?? "",
      toBooleanString(
        Boolean(
          (report.forecasts && report.forecasts.length > 0) ||
            (report.forecasting_data?.trend_projections?.length ?? 0) > 0
        )
      ),
      toBooleanString(
        Boolean(report.analyst_notes && report.analyst_notes.trim().length > 0)
      ),
      report.reliabilityConfig?.minClicks ?? "",
      report.reliabilityConfig?.minConversions ?? "",
      report.reliabilityConfig?.minWindowDays ?? "",
    ],
  ];
}

function buildKpiRows(report: ClientReportV2): CsvPrimitive[][] {
  const entries = report.high_level ?? [];
  const metricsMap = new Map<string, MetricEntry>();
  entries.forEach(entry => metricsMap.set(entry.label, entry));

  const rows: CsvPrimitive[][] = [
    [
      "report_id",
      "metric",
      "current_value",
      "previous_value",
      "change_fraction",
      "trend",
      "confidence_score",
      "confidence_level",
      "factors_volume",
      "factors_stability",
      "factors_recency",
      "factors_anomalies",
      "factors_backtest_quality",
      "factors_forecast_agreement",
      "reliability_flag",
      "reliability_codes",
      "reliability_levels",
      "reliability_note",
    ],
  ];

  KPI_ORDER.forEach(metricName => {
    const metric = metricsMap.get(metricName);
    if (!metric) return;

    const changeFraction =
      metric.pct_change === null || metric.pct_change === undefined
        ? ""
        : Number((metric.pct_change / 100).toFixed(6));

    rows.push([
      report.report_id ?? "",
      metricName,
      metric.current ?? "",
      metric.previous ?? "",
      changeFraction,
      metric.trend_direction ?? "flat",
      normalizeConfidenceScore(metric.confidence_score),
      confidenceLevelToLabel(metric.confidence),
      formatFactor(metric.confidence_volume_factor),
      formatFactor(metric.confidence_stability_factor),
      formatFactor(metric.confidence_recency_factor),
      formatFactor(metric.confidence_anomaly_penalty),
      formatFactor(metric.confidence_backtest_quality),
      formatFactor(metric.confidence_forecast_agreement),
      metric.reliability === undefined
        ? ""
        : metric.reliability.isReliable
          ? "true"
          : "false",
      metric.reliability?.reasons?.map(reason => reason.code).join("|") ?? "",
      metric.reliability?.reasons?.map(reason => reason.level).join("|") ?? "",
      metric.reliability?.minSampleNote ?? "",
    ]);
  });

  return rows;
}

function buildForecastRows(report: ClientReportV2): CsvPrimitive[][] {
  const projections = report.forecasting_data?.trend_projections ?? [];
  const currentRange = parseDateRange(report.period_dates?.current);
  const baseDate = currentRange.end;
  const reliabilityByMetric = new Map(
    (report.forecasts ?? [])
      .filter(forecast => forecast.metric)
      .map(forecast => [forecast.metric.toLowerCase(), forecast.reliability])
  );

  const header: CsvPrimitive[] = [
    "report_id",
    "metric",
    "horizon_days",
    "date",
    "q10",
    "q50",
    "q90",
    "backtest_sMAPE",
    "backtest_mae",
    "coverage_p90",
    "change_point",
    "anomaly",
    "reliability_flag",
    "reliability_codes",
    "reliability_levels",
  ];

  if (projections.length === 0) {
    return [header];
  }

  const rows: CsvPrimitive[][] = [header];

  projections.forEach(projection => {
    const horizonMatch = projection.period.match(/\d+/);
    const horizon = horizonMatch
      ? parseInt(horizonMatch[0], 10)
      : projection.projected_values.length;
    const quantiles = projection.quantiles;
    const backtest = projection.backtest;
    const diagnostics = projection.diagnostics;
    const changePoints = diagnostics?.changePoints ?? [];
    const anomalies = diagnostics?.anomalies ?? [];
    const fallbackSpread = Math.max(0.1, 1 - (projection.confidence ?? 0.5));
    const reliability = reliabilityByMetric.get(
      (projection.metric_name || "").toLowerCase()
    );
    const reliabilityFlag =
      reliability === undefined
        ? ""
        : reliability.isReliable
          ? "true"
          : "false";
    const reliabilityCodes =
      reliability?.reasons?.map(reason => reason.code).join("|") ?? "";
    const reliabilityLevels =
      reliability?.reasons?.map(reason => reason.level).join("|") ?? "";

    projection.projected_values.forEach((value, index) => {
      const targetDate = addDays(baseDate, index + 1);
      const fallbackQ50 = Number(value.toFixed(3));
      const fallbackQ10 = Number((value - value * fallbackSpread).toFixed(3));
      const fallbackQ90 = Number((value + value * fallbackSpread).toFixed(3));

      const q50 =
        quantiles?.p50?.[index] !== undefined
          ? quantiles.p50[index]
          : fallbackQ50;
      const q10 =
        quantiles?.p10?.[index] !== undefined
          ? quantiles.p10[index]
          : fallbackQ10;
      const q90 =
        quantiles?.p90?.[index] !== undefined
          ? quantiles.p90[index]
          : fallbackQ90;

      const sMAPE =
        backtest?.sMAPE !== undefined ? Number(backtest.sMAPE.toFixed(4)) : "";
      const mae =
        backtest?.mae !== undefined ? Number(backtest.mae.toFixed(3)) : "";
      const coverage =
        backtest?.coverage !== undefined
          ? Number(backtest.coverage.toFixed(3))
          : "";

      rows.push([
        report.report_id ?? "",
        (projection.metric_name || "").toLowerCase(),
        horizon,
        targetDate ?? "",
        Number(q10.toFixed(3)),
        Number(q50.toFixed(3)),
        Number(q90.toFixed(3)),
        sMAPE,
        mae,
        coverage,
        changePoints.includes(index),
        anomalies.includes(index),
        reliabilityFlag,
        reliabilityCodes,
        reliabilityLevels,
      ]);
    });
  });

  return rows;
}

function buildRecommendationRows(report: ClientReportV2): CsvPrimitive[][] {
  const header: CsvPrimitive[] = [
    "report_id",
    "horizon",
    "title",
    "action_1",
    "action_2",
    "action_3",
    "action_4",
    "action_5",
    "success_metric",
    "confidence_score",
    "confidence_level",
    "evidence_streak",
    "evidence_interval",
    "evidence_cvr",
  ];

  const rows: CsvPrimitive[][] = [header];
  const recommendations = report.recommendations ?? [];

  recommendations.forEach(rec => {
    const actions = rec.actions ?? [];
    const paddedActions = [...actions, "", "", "", "", ""].slice(0, 5);
    const confidenceNormalized =
      typeof rec.confidence === "number"
        ? rec.confidence > 1
          ? Math.max(0, Math.min(1, rec.confidence / 100))
          : Math.max(0, Math.min(1, rec.confidence))
        : undefined;
    const confidenceScore =
      typeof rec.confidence === "number"
        ? normalizeConfidenceScore(rec.confidence)
        : "";
    const confidenceLevel =
      confidenceNormalized === undefined
        ? ""
        : confidenceNormalized >= 0.66
          ? "High"
          : confidenceNormalized >= 0.33
            ? "Moderate"
            : "Low";

    rows.push([
      report.report_id ?? "",
      rec.horizon ?? "",
      rec.title ?? "",
      ...paddedActions,
      rec.success_metric ?? "",
      confidenceScore,
      confidenceLevel,
      "",
      "",
      "",
    ]);
  });

  return rows;
}

function buildQualityRows(report: ClientReportV2): CsvPrimitive[][] {
  const header: CsvPrimitive[] = [
    "report_id",
    "type",
    "date",
    "metric",
    "code",
    "message",
    "details",
  ];
  const rows: CsvPrimitive[][] = [header];

  (report.data_warnings ?? []).forEach(warning => {
    const type =
      warning.type === "anomaly" || warning.type === "change_point"
        ? warning.type
        : "warning";
    const code = warning.type ? warning.type.toUpperCase() : "WARNING";
    const affected = Array.isArray(warning.affected_metrics)
      ? warning.affected_metrics.join("; ")
      : "";

    rows.push([
      report.report_id ?? "",
      type,
      "",
      warning.affected_metrics?.[0] ?? "",
      code,
      warning.message ?? "",
      affected ? `Affected metrics: ${affected}` : "",
    ]);
  });

  (report.methodology ?? []).forEach(note => {
    rows.push([
      report.report_id ?? "",
      "methodology",
      "",
      "",
      note.title
        ? note.title.toUpperCase().replace(/[^A-Z0-9]+/g, "_")
        : "METHODOLOGY",
      note.title ?? "",
      [note.description, note.reference].filter(Boolean).join(" "),
    ]);
  });

  return rows;
}

export function toCsvArtifacts(report: ClientReportV2): CsvArtifact[] {
  return [
    { name: "report_meta.csv", rows: buildMetaRows(report) },
    { name: "kpis.csv", rows: buildKpiRows(report) },
    { name: "forecasts.csv", rows: buildForecastRows(report) },
    { name: "recommendations.csv", rows: buildRecommendationRows(report) },
    { name: "quality_and_methodology.csv", rows: buildQualityRows(report) },
  ];
}

export async function toZip(artifacts: CsvArtifact[]): Promise<Buffer> {
  const zip = new JSZip();
  artifacts.forEach(artifact => {
    const csvContent = toCsv(artifact.rows);
    zip.file(artifact.name, csvContent);
  });
  return zip.generateAsync({ type: "nodebuffer" });
}

export function getZipFilename(report: ClientReportV2): string {
  const slug =
    report.client_slug || toClientSlug(report.client_name ?? "client");
  const currentDates = parseDateRange(report.period_dates?.current);
  const date = currentDates.end ?? new Date().toISOString().slice(0, 10);
  return `${slug}_${date}_FunnelLIFT_AI_Report.zip`;
}
