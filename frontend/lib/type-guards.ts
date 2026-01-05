/**
 * TypeScript Type Guards for BenchBot
 *
 * REASONING:
 * Runtime type validation to prevent errors from API responses,
 * user inputs, and external data sources. Provides compile-time
 * and runtime type safety.
 *
 * DESIGN DECISIONS:
 * - Comprehensive validation with helpful error messages
 * - Type predicates for TypeScript narrowing
 * - Validation for API responses and CSV data
 * - Performance-optimized checks for large datasets
 */

// Core data structure type guards
export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && !isNaN(value) && isFinite(value);
}

export function isValidNumber(value: unknown): value is number {
  return isNumber(value) && value >= 0; // Marketing metrics should be non-negative
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

// CSV data validation
export interface CSVRow {
  [key: string]: string | number | undefined;
}

export function isValidCSVRow(row: unknown): row is CSVRow {
  if (!isObject(row)) return false;

  for (const [key, value] of Object.entries(row)) {
    if (!isString(key)) return false;
    if (value !== undefined && !isString(value) && !isNumber(value)) {
      return false;
    }
  }

  return true;
}

export function hasRequiredCSVColumns(
  row: CSVRow,
  requiredColumns: string[]
): boolean {
  return requiredColumns.every(
    column => column in row && row[column] !== undefined && row[column] !== ""
  );
}

// Marketing metric validation
export interface MetricData {
  Spend?: number;
  Impressions?: number;
  Clicks?: number;
  Leads?: number;
  Conversions?: number;
  CPL?: number;
  CVR?: number;
  CPA?: number;
  CTR?: number;
  CPC?: number;
  CPM?: number;
}

export function isValidMetricData(data: unknown): data is MetricData {
  if (!isObject(data)) return false;

  const validMetrics = [
    "Spend",
    "Impressions",
    "Clicks",
    "Leads",
    "Conversions",
    "CPL",
    "CVR",
    "CPA",
    "CTR",
    "CPC",
    "CPM",
  ];

  for (const [key, value] of Object.entries(data)) {
    if (!validMetrics.includes(key)) continue;
    if (value !== undefined && !isValidNumber(value)) {
      return false;
    }
  }

  return true;
}

// API response validation
export interface MetricDelta {
  label: string;
  current: number;
  previous: number;
  pct_change?: number;
  definition?: string;
  confidence?: "high" | "medium" | "low";
  trend_direction?: "up" | "down" | "flat";
  confidence_score?: number;
  confidence_factors?: string[];
  methodology?: {
    formula: string;
    adjustments?: string;
    why_it_matters?: string;
  };
  sample_size?: number;
  adjusted_value?: number;
  stability_index?: number;
  recent_change?: number;
  anomaly_count?: number;
}

export function isValidMetricDelta(delta: unknown): delta is MetricDelta {
  if (!isObject(delta)) return false;

  const d = delta as Record<string, unknown>;

  const hasValidMethodology =
    d.methodology === undefined ||
    (isObject(d.methodology) &&
      isString((d.methodology as Record<string, unknown>).formula) &&
      ((d.methodology as Record<string, unknown>).adjustments === undefined ||
        isString((d.methodology as Record<string, unknown>).adjustments)) &&
      ((d.methodology as Record<string, unknown>).why_it_matters ===
        undefined ||
        isString((d.methodology as Record<string, unknown>).why_it_matters)));

  const hasValidFactors =
    d.confidence_factors === undefined ||
    (Array.isArray(d.confidence_factors) &&
      d.confidence_factors.every(item => isString(item)));

  return (
    isString(d.label) &&
    isNumber(d.current) &&
    isNumber(d.previous) &&
    (d.pct_change === undefined || isNumber(d.pct_change)) &&
    (d.definition === undefined || isString(d.definition)) &&
    (d.confidence === undefined ||
      ["high", "medium", "low"].includes(d.confidence as string)) &&
    (d.trend_direction === undefined ||
      ["up", "down", "flat"].includes(d.trend_direction as string)) &&
    (d.confidence_score === undefined || isNumber(d.confidence_score)) &&
    hasValidFactors &&
    hasValidMethodology &&
    (d.sample_size === undefined || isNumber(d.sample_size)) &&
    (d.adjusted_value === undefined || isNumber(d.adjusted_value)) &&
    (d.stability_index === undefined || isNumber(d.stability_index)) &&
    (d.recent_change === undefined || isNumber(d.recent_change)) &&
    (d.anomaly_count === undefined || isNumber(d.anomaly_count))
  );
}

// File upload validation
export function isValidFile(file: unknown): file is File {
  return file instanceof File;
}

export function isValidCSVFile(file: File): boolean {
  return file.type === "text/csv" || file.name.toLowerCase().endsWith(".csv");
}

export function isFileSizeValid(
  file: File,
  maxSizeBytes: number = 10 * 1024 * 1024
): boolean {
  return file.size <= maxSizeBytes;
}

// OpenAI response validation
export interface OpenAIResponse {
  executive_summary?: {
    what_happened?: string[];
    efficiency?: string;
    interpretation?: string;
  };
  channel_insights?: Array<{
    channel?: string;
    summary?: string;
    bullet_points?: string[];
  }>;
  spend_analysis?: {
    spend_change_reasons?: Array<{
      reason?: string;
      likelihood?: string;
    }>;
  };
}

export function isValidOpenAIResponse(
  response: unknown
): response is OpenAIResponse {
  if (!isObject(response)) return false;

  const r = response as Record<string, unknown>;

  // Validate executive_summary structure
  if (r.executive_summary !== undefined) {
    if (!isObject(r.executive_summary)) return false;
    const exec = r.executive_summary as Record<string, unknown>;

    if (exec.what_happened !== undefined && !isArray(exec.what_happened))
      return false;
    if (exec.efficiency !== undefined && !isString(exec.efficiency))
      return false;
    if (exec.interpretation !== undefined && !isString(exec.interpretation))
      return false;
  }

  // Validate channel_insights structure
  if (r.channel_insights !== undefined) {
    if (!isArray(r.channel_insights)) return false;
    for (const insight of r.channel_insights) {
      if (!isObject(insight)) return false;
      const i = insight as Record<string, unknown>;
      if (i.channel !== undefined && !isString(i.channel)) return false;
      if (i.summary !== undefined && !isString(i.summary)) return false;
      if (i.bullet_points !== undefined && !isArray(i.bullet_points))
        return false;
    }
  }

  return true;
}

// Environment variable validation
export interface RequiredEnvVars {
  OPENAI_API_KEY: string;
  NEXT_PUBLIC_API_KEY: string;
  VALID_API_KEYS: string;
}

export function validateEnvironmentVariables(): RequiredEnvVars {
  const required = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    NEXT_PUBLIC_API_KEY: process.env.NEXT_PUBLIC_API_KEY,
    VALID_API_KEYS: process.env.VALID_API_KEYS,
  };

  const missing = Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }

  return required as RequiredEnvVars;
}

// API key validation
export function isValidAPIKey(key: unknown): key is string {
  return isString(key) && key.length > 8 && /^[a-zA-Z0-9_-]+$/.test(key);
}

// Form data validation
export interface ReportFormData {
  clientName: string;
  topChannels: number;
  rankBy: string;
  analystNotes?: string;
  enableForecasting: boolean;
  industry?: string;
}

export function isValidReportFormData(data: unknown): data is ReportFormData {
  if (!isObject(data)) return false;

  const d = data as Record<string, unknown>;

  return (
    isString(d.clientName) &&
    d.clientName.length > 0 &&
    isNumber(d.topChannels) &&
    d.topChannels >= 1 &&
    d.topChannels <= 20 &&
    isString(d.rankBy) &&
    (d.analystNotes === undefined || isString(d.analystNotes)) &&
    isBoolean(d.enableForecasting) &&
    (d.industry === undefined || isString(d.industry))
  );
}

// Utility function to safely parse JSON with type validation
export function safeJsonParse<T>(
  json: string,
  validator: (value: unknown) => value is T
): T | null {
  try {
    const parsed = JSON.parse(json);
    return validator(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Error handling type guard
export function isError(error: unknown): error is Error {
  return error instanceof Error;
}

export function createValidationError(
  field: string,
  value: unknown,
  expected: string
): Error {
  return new Error(
    `Invalid ${field}: expected ${expected}, got ${typeof value} (${JSON.stringify(value)})`
  );
}
