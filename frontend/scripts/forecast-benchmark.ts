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
  geo: string;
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

function configureEnvironment(mode: BenchmarkMode): void {
  // Set environment variables based on benchmark mode
  if (mode === "foundation") {
    process.env.FORECAST_USE_FOUNDATION_MODELS = "true";
  } else if (mode === "traditional") {
    process.env.FORECAST_USE_FOUNDATION_MODELS = "false";
  }
  // dev mode uses default settings
}

async function ensureDirectory(dir: string): Promise<void> {
  try {
    await fs.mkdir(dir, { recursive: true });
  } catch {
    // Directory already exists or other error
  }
}

function summariseMetric(
  values: number[]
): { mean: number; median: number; min: number; max: number } | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const median =
    sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];
  return {
    mean,
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}

function parseArgs(): CliOptions {
  const args = process.argv.slice(2);
  const opts: Record<string, string> = {};

  for (let i = 0; i < args.length; i += 1) {
    const current = args[i];
    if (current.startsWith("--")) {
      const key = current.replace(/^--/, "");
      const value =
        args[i + 1]?.startsWith("--") || args[i + 1] === undefined
          ? ""
          : args[i + 1];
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

  const industry =
    opts.industry ?? benchmarkConfig.defaultIndustry ?? "b2b_saas";
  const geo = opts.geo ?? benchmarkConfig.defaultGeo ?? "global";
  const periodsRaw = opts.periods ?? benchmarkConfig.defaultPeriods.join(",");
  const periods = periodsRaw
    .split(",")
    .map(period => period.trim())
    .filter(Boolean);

  const modeInput = (opts.mode ?? DEFAULT_MODE).toLowerCase();
  const mode: BenchmarkMode = ["dev", "foundation", "traditional"].includes(
    modeInput
  )
    ? (modeInput as BenchmarkMode)
    : DEFAULT_MODE;

  return {
    file: resolvedFile,
    orgId: opts.org ?? `org_benchmark`,
    campaignId: opts.campaign ?? slug,
    industry,
    geo,
    periods,
    mode,
    output: opts.output ? path.resolve(process.cwd(), opts.output) : undefined,
  };
}

async function main() {
  const options = parseArgs();
  configureEnvironment(options.mode);

  const service = createForecastingService();

  const start = performance.now();
  const forecast = await service.generateForecast(
    options.orgId,
    options.industry,
    options.geo,
    options.periods,
    {
      campaignId: options.campaignId,
    }
  );
  const runtimeMs = performance.now() - start;

  const projectionSummaries: ProjectionSummary[] =
    forecast.trend_projections.map(projection => {
      // Note: This benchmark script does not have access to the holdout data when running in DB mode.
      // The MAE, SMAPE, and bias calculations will be null.
      return {
        metric: projection.metric_name,
        period: projection.period,
        provider:
          projection.diagnostics?.foundationModel?.provider ??
          (projection.method.startsWith("foundation_model_")
            ? projection.method.replace("foundation_model_", "")
            : "traditional"),
        mae: null,
        smape: null,
        bias: null,
        diagnostics: projection.diagnostics ?? undefined,
      };
    });

  const maeValues = projectionSummaries
    .map(summary => summary.mae ?? NaN)
    .filter(Number.isFinite);
  const smapeValues = projectionSummaries
    .map(summary => summary.smape ?? NaN)
    .filter(Number.isFinite);

  const modeSummary = projectionSummaries.reduce<Record<string, number>>(
    (acc, summary) => {
      acc[summary.provider] = (acc[summary.provider] ?? 0) + 1;
      return acc;
    },
    {}
  );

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
  console.log(
    `Benchmark written to ${path.relative(process.cwd(), outputPath)}`
  );
}

main().catch(error => {
  // eslint-disable-next-line no-console
  console.error(
    "[forecast:benchmark] failed:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
