export function ensureNumber(value: unknown, label: string): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    throw new Error(`${label} missing or invalid`);
  }
  return numeric;
}

type PeriodDates = {
  current?: string | null;
  previous?: string | null;
};

type HighLevelMetric = {
  label?: string;
  current?: unknown;
  previous?: unknown;
};

type ReportLike = {
  client_name?: string;
  period_dates?: PeriodDates;
  high_level?: HighLevelMetric[];
};

export function guardReportDTO(report: ReportLike): void {
  if (!report || typeof report !== "object") {
    throw new Error("Report DTO missing");
  }

  if (!report.client_name) {
    throw new Error("client_name missing");
  }

  const period = report.period_dates;
  if (!period || !period.current || !period.previous) {
    throw new Error("period_dates missing or incomplete");
  }

  if (!Array.isArray(report.high_level) || report.high_level.length === 0) {
    throw new Error("high_level metrics missing");
  }

  report.high_level.forEach((metric, index) => {
    const prefix = `high_level[${index}]`;
    ensureNumber(metric.current, `${prefix}.current`);
    ensureNumber(metric.previous, `${prefix}.previous`);
  });
}
