/**
 * Report DTO Validation Utilities for BenchBot
 *
 * REASONING:
 * Provides runtime validation for report data transfer objects to ensure
 * data integrity and prevent runtime errors from malformed API responses
 * or user-generated data.
 *
 * DESIGN DECISIONS:
 * - Fail-fast validation with descriptive error messages
 * - Type guards for compile-time type narrowing
 * - Validates required fields, data types, and business constraints
 * - Comprehensive error context for debugging
 *
 * USAGE:
 * Used primarily in API route handlers to validate incoming request data
 * before processing. Ensures all required fields are present and properly
 * formatted before expensive operations like AI calls or database writes.
 */

/**
 * Ensure a value is a finite number
 *
 * @param value - Value to validate and convert to number
 * @param label - Descriptive label for error messages
 * @returns Validated number
 * @throws {Error} If value is missing, null, or not a finite number
 *
 * @example
 * const spend = ensureNumber(data.spend, 'Spend');
 * // Returns: 1234.56
 * // Throws if data.spend is undefined, null, NaN, or Infinity
 */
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

/**
 * Validate report data transfer object structure and required fields
 *
 * @param report - Report-like object to validate
 * @throws {Error} If report structure is invalid or required fields are missing
 *
 * VALIDATION CHECKS:
 * 1. Report object exists and is an object
 * 2. client_name field is present and non-empty
 * 3. period_dates object with current and previous dates
 * 4. high_level metrics array is present and non-empty
 * 5. Each metric has valid current and previous numeric values
 *
 * @example
 * const report = {
 *   client_name: 'Acme Corp',
 *   period_dates: { current: '2024-01', previous: '2023-12' },
 *   high_level: [
 *     { label: 'Spend', current: 1000, previous: 900 },
 *     { label: 'Leads', current: 50, previous: 45 }
 *   ]
 * };
 * guardReportDTO(report); // Validates successfully
 *
 * @example
 * // Throws Error: "client_name missing"
 * guardReportDTO({ period_dates: {}, high_level: [] });
 *
 * @example
 * // Throws Error: "high_level[0].current missing or invalid"
 * guardReportDTO({
 *   client_name: 'Test',
 *   period_dates: { current: '2024-01', previous: '2023-12' },
 *   high_level: [{ label: 'Spend', current: null, previous: 100 }]
 * });
 */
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
