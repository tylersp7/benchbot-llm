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

import { ClientReport, MetricDelta } from "@/lib/server/reporting";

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
 */
export function guardReportDTO(report: ClientReport): ClientReport {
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

  report.high_level.forEach((metric: MetricDelta, index: number) => {
    const prefix = `high_level[${index}]`;
    // MetricDelta.current and previous can be numbers or null/undefined, but ensureNumber expects finite number
    // We'll only validate if they are explicitly provided and not null/undefined
    if (metric.current !== undefined && metric.current !== null) {
      ensureNumber(metric.current, `${prefix}.current`);
    }
    if (metric.previous !== undefined && metric.previous !== null) {
      ensureNumber(metric.previous, `${prefix}.previous`);
    }
  });

  return report;
}
