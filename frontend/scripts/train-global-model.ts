#!/usr/bin/env node

import path from "path";
import {
  GlobalModelTrainer,
  GlobalModelConfig,
} from "../lib/server/transfer-learning";

interface CliOptions {
  version: string;
  metrics: string[];
  minCampaignsPerOrg: number;
  minDataPoints: number;
  channelAggregation: boolean;
  industryAggregation: boolean;
}

function parseArgs(): CliOptions {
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

  const timestampVersion = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\..+$/, "");

  const version = opts.version ?? `v${timestampVersion}`;
  const metrics = opts.metrics
    ?.split(",")
    .map(metric => metric.trim())
    .filter(Boolean) ?? [
    "spend",
    "impressions",
    "clicks",
    "leads",
    "conversions",
  ];

  const minCampaignsPerOrg = opts.minCampaigns
    ? Number.parseInt(opts.minCampaigns, 10)
    : 3;
  const minDataPoints = opts.minDataPoints
    ? Number.parseInt(opts.minDataPoints, 10)
    : 14;

  return {
    version,
    metrics,
    minCampaignsPerOrg: Number.isNaN(minCampaignsPerOrg)
      ? 3
      : minCampaignsPerOrg,
    minDataPoints: Number.isNaN(minDataPoints) ? 14 : minDataPoints,
    channelAggregation: opts.channelAggregation !== "false",
    industryAggregation: opts.industryAggregation === "true",
  };
}

async function main() {
  const options = parseArgs();

  const trainer = new GlobalModelTrainer();
  const config: GlobalModelConfig = {
    modelType: "statistical_ensemble",
    version: options.version,
    metrics: options.metrics,
    minCampaignsPerOrg: options.minCampaignsPerOrg,
    minDataPoints: options.minDataPoints,
    industryAggregation: options.industryAggregation,
    channelAggregation: options.channelAggregation,
  };

  // eslint-disable-next-line no-console
  console.log("[transfer-learning] training global model with config:", {
    version: config.version,
    metrics: config.metrics,
    minCampaignsPerOrg: config.minCampaignsPerOrg,
    minDataPoints: config.minDataPoints,
    channelAggregation: config.channelAggregation,
    industryAggregation: config.industryAggregation,
  });

  const modelId = await trainer.trainGlobalModel(config);

  // eslint-disable-next-line no-console
  console.log(`[transfer-learning] training complete. model_id=${modelId}`);
}

main().catch(error => {
  // eslint-disable-next-line no-console
  console.error(
    "[transfer-learning] training failed:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
