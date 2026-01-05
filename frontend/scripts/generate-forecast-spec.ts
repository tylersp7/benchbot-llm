#!/usr/bin/env node

import fs from "fs/promises";
import path from "path";
import benchmarkConfig from "../benchmarks/config.json";

interface BenchmarkPayload {
  meta: {
    timestamp: string;
    file: string;
    orgId: string;
    campaignId: string;
    industry: string;
    periods: string[];
    mode: string;
  };
  runtimeMs: number;
  projections: Array<{
    metric: string;
    period: string;
    provider: string;
    mae: number | null;
    smape: number | null;
    bias: number | null;
  }>;
  aggregates: {
    mae: { mean: number | null; max: number | null };
    smape: { mean: number | null; max: number | null };
    providerUsage: Record<string, number>;
  };
  thresholds?: {
    mae?: number;
    smape?: number;
  };
}

interface SpecCliOptions {
  input: string;
  output?: string;
  title?: string;
}

function parseArgs(): SpecCliOptions {
  const args = process.argv.slice(2);
  const opts: Record<string, string> = {};

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token.startsWith("--")) {
      const key = token.replace(/^--/, "");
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

  const input = opts.input ?? opts.i;
  if (!input) {
    throw new Error("Missing required --input <benchmark-json>");
  }

  return {
    input: path.resolve(process.cwd(), input),
    output: opts.output ? path.resolve(process.cwd(), opts.output) : undefined,
    title: opts.title,
  };
}

function formatNumber(value: number | null, fractionDigits = 3): string {
  if (value === null || Number.isNaN(value)) {
    return "n/a";
  }
  return value.toFixed(fractionDigits);
}

function buildProviderTable(providerUsage: Record<string, number>): string {
  const total =
    Object.values(providerUsage).reduce((sum, count) => sum + count, 0) || 1;
  const rows = Object.entries(providerUsage)
    .sort(([, a], [, b]) => b - a)
    .map(([provider, count]) => {
      const pct = ((count / total) * 100).toFixed(1);
      return `| ${provider} | ${count} | ${pct}% |`;
    });
  if (rows.length === 0) {
    rows.push("| — | 0 | 0% |");
  }
  return [
    "| Provider | Count | Share |",
    "| --- | ---: | ---: |",
    ...rows,
  ].join("\n");
}

function deriveFindings(payload: BenchmarkPayload): string[] {
  const findings: string[] = [];
  const { aggregates, thresholds } = payload;

  if (aggregates.mae.mean !== null && thresholds?.mae !== undefined) {
    if (aggregates.mae.mean > thresholds.mae) {
      findings.push(
        `MAE mean ${formatNumber(aggregates.mae.mean)} exceeds threshold ${thresholds.mae}. Review feature scaling or holdout selection.`
      );
    } else {
      findings.push(
        `MAE mean ${formatNumber(aggregates.mae.mean)} is within threshold ${thresholds.mae}.`
      );
    }
  }

  if (aggregates.smape.mean !== null && thresholds?.smape !== undefined) {
    if (aggregates.smape.mean > thresholds.smape) {
      findings.push(
        `sMAPE mean ${formatNumber(aggregates.smape.mean)} exceeds threshold ${thresholds.smape}. Investigate volatility adjustments.`
      );
    } else {
      findings.push(
        `sMAPE mean ${formatNumber(aggregates.smape.mean)} is within threshold ${thresholds.smape}.`
      );
    }
  }

  return findings;
}

function buildSpecMarkdown(payload: BenchmarkPayload, title?: string): string {
  const generatedTitle =
    title ??
    `_ForecastModel_${payload.meta.campaignId}_${payload.meta.timestamp.slice(0, 10)}_Spec`;

  const providerTable = buildProviderTable(payload.aggregates.providerUsage);
  const findings = deriveFindings(payload);

  const metricHighlights = payload.projections
    .slice(0, 5)
    .map(summary => {
      const mae = summary.mae !== null ? formatNumber(summary.mae, 4) : "n/a";
      const smape =
        summary.smape !== null ? formatNumber(summary.smape, 4) : "n/a";
      return `- ${summary.metric} (${summary.period}): provider=${summary.provider}, MAE=${mae}, sMAPE=${smape}`;
    })
    .join("\n");

  return `# ${generatedTitle}

## Benchmark Summary

- Collected: ${payload.meta.timestamp}
- Dataset: \`${payload.meta.file}\`
- Org / Campaign: \`${payload.meta.orgId}\` / \`${payload.meta.campaignId}\`
- Industry: ${payload.meta.industry}
- Periods: ${payload.meta.periods.join(", ")}
- Mode: ${payload.meta.mode}
- Runtime: ${formatNumber(payload.runtimeMs, 2)} ms

## Aggregate Metrics

- MAE: mean=${formatNumber(payload.aggregates.mae.mean, 4)}, max=${formatNumber(
    payload.aggregates.mae.max,
    4
  )}
- sMAPE: mean=${formatNumber(payload.aggregates.smape.mean, 4)}, max=${formatNumber(
    payload.aggregates.smape.max,
    4
  )}

## Provider Usage

${providerTable}

## Highlighted Projections

${metricHighlights || "- No projections available"}

## Findings

${findings.length > 0 ? findings.map(item => `- ${item}`).join("\n") : "- n/a"}

## Next Actions

1. Promote dev mode results to shared benchmarks (run \`npm run forecast:benchmark -- --mode dev\` for each fixture).
2. Validate production provider metrics before toggling \`FORECAST_DEV_MODE=false\` in CI.
3. Update \`BenchBot_Forecast_Enhancements_Spec.md\` with any threshold or workflow adjustments.
`;
}

async function ensureDirectory(dirPath: string) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function main() {
  const options = parseArgs();
  const fileContents = await fs.readFile(options.input, "utf8");
  const payload = JSON.parse(fileContents) as BenchmarkPayload;

  const specDir = options.output
    ? path.dirname(options.output)
    : path.resolve(process.cwd(), benchmarkConfig.specDir);
  await ensureDirectory(specDir);

  const defaultName = `_ForecastModel_${payload.meta.campaignId}_${Date.now()
    .toString(36)
    .toUpperCase()}.md`;
  const outputPath = options.output ?? path.join(specDir, defaultName);

  const markdown = buildSpecMarkdown(payload, options.title);
  await fs.writeFile(outputPath, markdown, "utf8");

  // eslint-disable-next-line no-console
  console.log(`Spec generated at ${path.relative(process.cwd(), outputPath)}`);
}

main().catch(error => {
  // eslint-disable-next-line no-console
  console.error(
    "[forecast:spec] failed:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
