import { emitTelemetry } from "./telemetry";

export type DataQualityFlag = {
  severity: "info" | "warn" | "block";
};

export type AccuracySnapshot = {
  smape?: number | null;
  coverage?: number | null;
};

export type ConfidenceInputs = {
  kpis: {
    clicks?: number | null;
  };
  accuracy: AccuracySnapshot | null;
  dq: DataQualityFlag[];
  telemetryContext?: ConfidenceTelemetryContext;
};

export type ConfidenceResult = {
  base: number;
  adjusted: number;
  reasons: string[];
};

export type ConfidenceTelemetryContext = {
  orgId?: string;
  metric?: string;
  periodStart?: string | Date | null;
  periodEnd?: string | Date | null;
  source?: string;
};

export function computeConfidence(inputs: ConfidenceInputs): ConfidenceResult {
  let base = 70;
  const clicks = Number(inputs.kpis.clicks ?? 0);

  if (clicks < 200) {
    base -= 10;
  }
  if (clicks < 100) {
    base -= 10;
  }

  for (const flag of inputs.dq) {
    if (flag.severity === "block") {
      base -= 25;
    } else if (flag.severity === "warn") {
      base -= 10;
    }
  }

  const smape = inputs.accuracy?.smape;
  if (smape !== null && smape !== undefined) {
    if (smape <= 0.2) {
      base += 5;
    } else if (smape >= 0.4) {
      base -= 10;
    }
  }

  const coverage = inputs.accuracy?.coverage;
  if (coverage !== null && coverage !== undefined && coverage < 0.6) {
    base -= 5;
  }

  const adjusted = Math.max(5, Math.min(95, Math.round(base)));
  const reasons: string[] = [];

  if (clicks < 200) {
    reasons.push(`Low clicks (${clicks})`);
  }

  if (inputs.dq.some(flag => flag.severity === "block")) {
    reasons.push("Critical data quality issue");
  } else if (inputs.dq.some(flag => flag.severity === "warn")) {
    reasons.push("Data quality warning");
  }

  if (smape !== null && smape !== undefined) {
    reasons.push(`Recent forecast sMAPE ${(smape * 100).toFixed(0)}%`);
  }

  if (coverage !== null && coverage !== undefined) {
    reasons.push(
      `Prediction interval coverage ${(coverage * 100).toFixed(0)}%`
    );
  }

  const delta = adjusted - base;
  if (inputs.telemetryContext && delta !== 0) {
    const stringify = (
      value: string | Date | null | undefined
    ): string | null => {
      if (!value) {
        return null;
      }
      if (value instanceof Date) {
        return value.toISOString();
      }
      return value;
    };

    emitTelemetry("confidence_adjusted", {
      orgId: inputs.telemetryContext.orgId ?? null,
      metric: inputs.telemetryContext.metric ?? "leads",
      periodStart: stringify(inputs.telemetryContext.periodStart),
      periodEnd: stringify(inputs.telemetryContext.periodEnd),
      base,
      adjusted,
      delta,
      reasons,
      source: inputs.telemetryContext.source ?? "computeConfidence",
    });
  }

  return { base, adjusted, reasons };
}
