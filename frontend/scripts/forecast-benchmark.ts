#!/usr/bin/env node

import fs from "fs/promises";
import path from "path";
import { performance } from "perf_hooks";
import Papa from "papaparse";
import { createForecastingService } from "../lib/server/forecasting-with-foundation-models";
import type { CSVRow } from "../lib/type-guards";
import benchmarkConfig from "../benchmarks/config.json";

type BenchmarkMode = "dev" | "foundation" | "traditional";

interface CliOptions {
  file: string;
  orgId: string;
  campaignId: string;
  industry: string;
  periods: string[];
  mode: BenchmarkMode;
  output?: string;
}

interface ProjectionSummary {
  metric: string;
  period: string;
  provider: string;
  mae: number | null;
  smape: number | null;
  bias: number | null;
  diagnostics?: Record<string, unknown>;
}

const DEFAULT_MODE: BenchmarkMode = "dev";

function parseArgs(): CliOptions {
  const args = process.argv.slice(2);
  const opts: Record<string, string> = {};

  for (let i = 0; i < args.length; i += 1) {
    const current = args[i];
    if (current.startsWith("--")) {
      const key = current.replace(/^--/, "");
      const value = args[i + 1]?.startsWith("--") || args[i + 1] === undefined ? "" : args[i + 1];
      if (value !== "") {
        opts[key] = value;
        i += 1;
      } else {
        opts[key] = "true";
      }
    }
  }

  const file = opts.file ?? opts.f;
  if (!file) {
    throw new Error("Missing required --file <path-to-csv>");
  }

  const resolvedFile = path.resolve(process.cwd(), file);
  const slug = path.parse(resolvedFile).name.replace(/\W+/g, "-").toLowerCase();

  const industry = opts.industry ?? benchmarkConfig.defaultIndustry ?? "b2b_saas";
  const periodsRaw = opts.periods ?? benchmarkConfig.defaultPeriods.join(",");
  const periods = periodsRaw.split(",").map(period => period.trim()).filter(Boolean);

  const modeInput = (opts.mode ?? DEFAULT_MODE).toLowerCase();
  const mode: BenchmarkMode = ["dev", "foundation", "traditional"].includes(modeInput)
    ? (modeInput as BenchmarkMode)
    : DEFAULT_MODE;

  return {
    file: resolvedFile,
    orgId: opts.org ?? `org_benchmark`,
    campaignId: opts.campaign ?? slug,
    industry,
    periods,
    mode,
    output: opts.output ? path.resolve(process.cwd(), opts.output) : undefined,
  };
}

async function readCsv(file: string): Promise<CSVRow[]> {
  const raw = await fs.readFile(file, "utf8");
  const parsed = Papa.parse<CSVRow>(raw, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    const err = parsed.errors[0];
    throw new Error(`CSV parse error at row ${err.row ?? "unknown"}: ${err.message}`);
  }

  return parsed.data;
}

function extractMetricSeries(rows: CSVRow[], metric: string): number[] {
  const keyCandidates = [metric, metric.toLowerCase(), metric.toUpperCase()];
  return rows
    .map(row => {
      for (const key of keyCandidates) {
        if (key in row) {
          const value = row[key];
          if (typeof value === "number") {
            return value;
          }
          if (typeof value === "string" && value.trim().length > 0) {
            const parsed = Number(value);
            if (Number.isFinite(parsed)) {
              return parsed;
            }
          }
        }
      }
      return NaN;
    })
    .filter(value => Number.isFinite(value));
}

function mean(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function computeMae(forecast: number[], actual: number[]): number | null {
  if (forecast.length === 0 || actual.length === 0 || forecast.length !== actual.length) {
    return null;
  }
  const errors = forecast.map((value, idx) => Math.abs(value - actual[idx]));
  return mean(errors);
}

function computeSmape(forecast: number[], actual: number[]): number | null {
  if (forecast.length === 0 || actual.length === 0 || forecast.length !== actual.length) {
    return null;
  }
  const ratios = forecast.map((value, idx) => {
    const denom = Math.abs(value) + Math.abs(actual[idx]);
    if (denom === 0) {
      return 0;
    }
    return (2 * Math.abs(value - actual[idx])) / denom;
  });
  return mean(ratios);
}

function computeBias(forecast: number[], actual: number[]): number | null {
  if (forecast.length === 0 || actual.length === 0 || forecast.length !== actual.length) {
    return null;
  }
  const diffs = forecast.map((value, idx) => value - actual[idx]);
  return mean(diffs);
}

function summariseMetric(values: number[]): { mean: number | null; max: number | null } {
  if (values.length === 0) {
    return { mean: null, max: null };
  }
  return {
    mean: mean(values),
    max: Math.max(...values),
  };
}

function configureEnvironment(mode: BenchmarkMode) {
  if (mode === "dev") {
    process.env.FORECAST_DEV_MODE = "true";
    process.env.FOUNDATION_MODELS_ENABLED = "true";
  } else if (mode === "foundation") {
    process.env.FORECAST_DEV_MODE = "false";
    process.env.FOUNDATION_MODELS_ENABLED = "true";
  } else {
    process.env.FORECAST_DEV_MODE = "false";
    process.env.FOUNDATION_MODELS_ENABLED = "false";
  }
}

async function ensureDirectory(dirPath: string) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function main() {
  const options = parseArgs();
  configureEnvironment(options.mode);

  const csvRows = await readCsv(options.file);
  if (csvRows.length === 0) {
    throw new Error("CSV file contained no rows");
  }

  const horizons = options.periods
    .map(period => parseInt(period, 10))
    .filter(value => Number.isFinite(value) && value > 0);

  if (horizons.length === 0) {
    throw new Error("No valid forecast horizons supplied");
  }

  const holdoutLength = Math.max(...horizons);
  if (csvRows.length <= holdoutLength + 3) {
    throw new Error(
      `Dataset too short (${csvRows.length} rows) for holdout window of ${holdoutLength} days`
    );
  }

  const trainingRows = csvRows.slice(0, csvRows.length - holdoutLength);
  const holdoutRows = csvRows.slice(csvRows.length - holdoutLength);

  const service = createForecastingService();

  const start = performance.now();
  const forecast = await service.generateForecast(trainingRows, options.industry, options.periods, {
    orgId: options.orgId,
    campaignId: options.campaignId,
  });
  const runtimeMs = performance.now() - start;

  const projectionSummaries: ProjectionSummary[] = forecast.trend_projections.map(projection => {
    const horizon = parseInt(projection.period, 10);
    const actualSeries = extractMetricSeries(holdoutRows, projection.metric_name).slice(0, horizon);
    const mae = computeMae(projection.projected_values.slice(0, actualSeries.length), actualSeries);
    const smape = computeSmape(
      projection.projected_values.slice(0, actualSeries.length),
      actualSeries
    );
    const bias = computeBias(
      projection.projected_values.slice(0, actualSeries.length),
      actualSeries
    );

    const provider =
      projection.diagnostics?.foundationModel?.provider ??
      (projection.method.startsWith("foundation_model_")
        ? projection.method.replace("foundation_model_", "")
        : "traditional");

    return {
      metric: projection.metric_name,
      period: projection.period,
      provider,
      mae,
      smape,
      bias,
      diagnostics: projection.diagnostics ?? undefined,
    };
  });

  const maeValues = projectionSummaries.map(summary => summary.mae ?? NaN).filter(Number.isFinite);
  const smapeValues = projectionSummaries
    .map(summary => summary.smape ?? NaN)
    .filter(Number.isFinite);

  const modeSummary = projectionSummaries.reduce<Record<string, number>>((acc, summary) => {
    acc[summary.provider] = (acc[summary.provider] ?? 0) + 1;
    return acc;
  }, {});

  const outputDir =
    options.output !== undefined
      ? path.dirname(options.output)
      : path.resolve(process.cwd(), benchmarkConfig.outputDir);
  await ensureDirectory(outputDir);

  const outputPath =
    options.output ??
    path.join(
      outputDir,
      `benchmark-${options.campaignId}-${Date.now().toString(36)}.json`
    );

  const payload = {
    meta: {
      timestamp: new Date().toISOString(),
      file: path.relative(process.cwd(), options.file),
      orgId: options.orgId,
      campaignId: options.campaignId,
      industry: options.industry,
      periods: options.periods,
      mode: options.mode,
    },
    runtimeMs,
    projections: projectionSummaries,
    aggregates: {
      mae: summariseMetric(maeValues),
      smape: summariseMetric(smapeValues),
      providerUsage: modeSummary,
    },
    thresholds: benchmarkConfig.thresholds,
  };

  await fs.writeFile(outputPath, JSON.stringify(payload, null, 2), "utf8");

  // eslint-disable-next-line no-console
  console.log(`Benchmark written to ${path.relative(process.cwd(), outputPath)}`);
}

main().catch(error => {
  // eslint-disable-next-line no-console
  console.error("[forecast:benchmark] failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
