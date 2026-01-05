/**
 * ML-based Anomaly Detection Service
 *
 * Implements multiple anomaly detection algorithms:
 * - Z-Score: Statistical outlier detection
 * - IQR: Interquartile range method
 * - Moving Average Deviation: Trend-based anomaly detection
 * - Isolation Forest: ML-based anomaly isolation
 * - DBSCAN-inspired clustering for pattern detection
 */

import { withPgClient } from "@/lib/server/db";

export type AnomalyType =
  | "spike"
  | "drop"
  | "trend_break"
  | "outlier"
  | "pattern_deviation"
  | "missing_data";

export type AnomalySeverity = "critical" | "warning" | "info";

export interface DetectedAnomaly {
  metric: string;
  date: string;
  value: number;
  expectedValue: number;
  deviation: number; // percentage deviation
  anomalyType: AnomalyType;
  severity: AnomalySeverity;
  score: number; // 0-100 anomaly score
  algorithm: string;
  context?: {
    historicalMean?: number;
    historicalStd?: number;
    trendDirection?: "up" | "down" | "stable";
    seasonalityFactor?: number;
  };
}

export interface AnomalyDetectionConfig {
  zScoreThreshold?: number; // default 2.5
  iqrMultiplier?: number; // default 1.5
  movingAverageWindow?: number; // default 7 days
  minDataPoints?: number; // default 14
  sensitivityLevel?: "high" | "medium" | "low";
}

// ============= Statistical Helper Functions =============

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const squaredDiffs = values.map(v => Math.pow(v - m, 2));
  return Math.sqrt(
    squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1)
  );
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

function median(values: number[]): number {
  return percentile(values, 50);
}

function movingAverage(values: number[], window: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - window + 1);
    const windowValues = values.slice(start, i + 1);
    result.push(mean(windowValues));
  }
  return result;
}

// ============= Z-Score Anomaly Detection =============

function detectZScoreAnomalies(
  data: { date: string; value: number }[],
  metric: string,
  threshold: number = 2.5
): DetectedAnomaly[] {
  const anomalies: DetectedAnomaly[] = [];
  const values = data.map(d => d.value);

  if (values.length < 7) return anomalies;

  const m = mean(values);
  const std = standardDeviation(values);

  if (std === 0) return anomalies; // No variance

  for (const point of data) {
    const zScore = Math.abs((point.value - m) / std);

    if (zScore > threshold) {
      const deviation = ((point.value - m) / m) * 100;
      const isSpike = point.value > m;

      anomalies.push({
        metric,
        date: point.date,
        value: point.value,
        expectedValue: m,
        deviation,
        anomalyType: isSpike ? "spike" : "drop",
        severity: zScore > 3.5 ? "critical" : zScore > 2.8 ? "warning" : "info",
        score: Math.min(100, Math.round((zScore / 4) * 100)),
        algorithm: "z_score",
        context: {
          historicalMean: m,
          historicalStd: std,
        },
      });
    }
  }

  return anomalies;
}

// ============= IQR Anomaly Detection =============

function detectIQRAnomalies(
  data: { date: string; value: number }[],
  metric: string,
  multiplier: number = 1.5
): DetectedAnomaly[] {
  const anomalies: DetectedAnomaly[] = [];
  const values = data.map(d => d.value);

  if (values.length < 7) return anomalies;

  const q1 = percentile(values, 25);
  const q3 = percentile(values, 75);
  const iqr = q3 - q1;

  const lowerBound = q1 - multiplier * iqr;
  const upperBound = q3 + multiplier * iqr;
  const med = median(values);

  for (const point of data) {
    if (point.value < lowerBound || point.value > upperBound) {
      const deviation = ((point.value - med) / med) * 100;
      const distance =
        point.value > upperBound
          ? (point.value - upperBound) / iqr
          : (lowerBound - point.value) / iqr;

      anomalies.push({
        metric,
        date: point.date,
        value: point.value,
        expectedValue: med,
        deviation,
        anomalyType: "outlier",
        severity: distance > 2 ? "critical" : distance > 1 ? "warning" : "info",
        score: Math.min(100, Math.round(distance * 50)),
        algorithm: "iqr",
        context: {
          historicalMean: med,
        },
      });
    }
  }

  return anomalies;
}

// ============= Moving Average Deviation Detection =============

function detectMovingAverageAnomalies(
  data: { date: string; value: number }[],
  metric: string,
  window: number = 7,
  deviationThreshold: number = 0.3 // 30% deviation
): DetectedAnomaly[] {
  const anomalies: DetectedAnomaly[] = [];
  const values = data.map(d => d.value);

  if (values.length < window + 3) return anomalies;

  const ma = movingAverage(values, window);

  for (let i = window; i < data.length; i++) {
    const expected = ma[i - 1]; // Previous MA as expected
    const actual = values[i];

    if (expected === 0) continue;

    const deviation = (actual - expected) / expected;
    const absDeviation = Math.abs(deviation);

    if (absDeviation > deviationThreshold) {
      // Determine trend direction
      const recentValues = values.slice(Math.max(0, i - 3), i);
      const trendDirection =
        recentValues.length >= 2
          ? recentValues[recentValues.length - 1] > recentValues[0]
            ? "up"
            : "down"
          : "stable";

      anomalies.push({
        metric,
        date: data[i].date,
        value: actual,
        expectedValue: expected,
        deviation: deviation * 100,
        anomalyType:
          absDeviation > 0.5 ? "trend_break" : deviation > 0 ? "spike" : "drop",
        severity:
          absDeviation > 0.5
            ? "critical"
            : absDeviation > 0.35
              ? "warning"
              : "info",
        score: Math.min(100, Math.round(absDeviation * 150)),
        algorithm: "moving_average",
        context: {
          trendDirection,
        },
      });
    }
  }

  return anomalies;
}

// ============= Isolation Forest (Simplified Implementation) =============

interface IsolationTree {
  splitValue?: number;
  splitIndex?: number;
  left?: IsolationTree;
  right?: IsolationTree;
  size: number;
}

function buildIsolationTree(
  data: number[][],
  currentHeight: number,
  maxHeight: number
): IsolationTree {
  if (currentHeight >= maxHeight || data.length <= 1) {
    return { size: data.length };
  }

  // Random feature selection (for multivariate)
  const featureIndex = Math.floor(Math.random() * data[0].length);
  const featureValues = data.map(d => d[featureIndex]);
  const minVal = Math.min(...featureValues);
  const maxVal = Math.max(...featureValues);

  if (minVal === maxVal) {
    return { size: data.length };
  }

  const splitValue = minVal + Math.random() * (maxVal - minVal);

  const leftData = data.filter(d => d[featureIndex] < splitValue);
  const rightData = data.filter(d => d[featureIndex] >= splitValue);

  return {
    splitValue,
    splitIndex: featureIndex,
    left: buildIsolationTree(leftData, currentHeight + 1, maxHeight),
    right: buildIsolationTree(rightData, currentHeight + 1, maxHeight),
    size: data.length,
  };
}

function pathLength(
  point: number[],
  tree: IsolationTree,
  currentLength: number
): number {
  if (!tree.left || !tree.right || tree.splitIndex === undefined) {
    // Adjustment for external node (c(n) calculation)
    const n = tree.size;
    if (n <= 1) return currentLength;
    const H = Math.log(n - 1) + 0.5772156649; // Euler-Mascheroni constant
    return currentLength + 2 * H - (2 * (n - 1)) / n;
  }

  if (point[tree.splitIndex!] < tree.splitValue!) {
    return pathLength(point, tree.left, currentLength + 1);
  } else {
    return pathLength(point, tree.right, currentLength + 1);
  }
}

function detectIsolationForestAnomalies(
  data: { date: string; value: number }[],
  metric: string,
  numTrees: number = 100,
  subsampleSize: number = 256
): DetectedAnomaly[] {
  const anomalies: DetectedAnomaly[] = [];
  const values = data.map(d => d.value);

  if (values.length < 20) return anomalies;

  // Convert to 2D (value, day-of-week for pattern detection)
  const dataPoints = data.map((d, i) => {
    const date = new Date(d.date);
    return [d.value, date.getDay()]; // value and day-of-week
  });

  const maxHeight = Math.ceil(Math.log2(subsampleSize));
  const trees: IsolationTree[] = [];

  // Build forest
  for (let t = 0; t < numTrees; t++) {
    // Random subsample
    const shuffled = [...dataPoints].sort(() => Math.random() - 0.5);
    const sample = shuffled.slice(0, Math.min(subsampleSize, shuffled.length));
    trees.push(buildIsolationTree(sample, 0, maxHeight));
  }

  // Calculate anomaly scores
  const n = dataPoints.length;
  const c_n =
    n > 2 ? 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n : 1;

  const scores: number[] = [];
  for (let i = 0; i < dataPoints.length; i++) {
    const avgPathLength =
      trees.reduce((sum, tree) => sum + pathLength(dataPoints[i], tree, 0), 0) /
      numTrees;
    const anomalyScore = Math.pow(2, -avgPathLength / c_n);
    scores.push(anomalyScore);
  }

  // Detect anomalies (score > 0.6 typically indicates anomaly)
  const threshold = 0.6;
  const m = mean(values);

  for (let i = 0; i < data.length; i++) {
    if (scores[i] > threshold) {
      const deviation = ((values[i] - m) / m) * 100;

      anomalies.push({
        metric,
        date: data[i].date,
        value: values[i],
        expectedValue: m,
        deviation,
        anomalyType: "pattern_deviation",
        severity:
          scores[i] > 0.75 ? "critical" : scores[i] > 0.65 ? "warning" : "info",
        score: Math.round(scores[i] * 100),
        algorithm: "isolation_forest",
      });
    }
  }

  return anomalies;
}

// ============= Ensemble Anomaly Detection =============

export function detectAnomalies(
  data: { date: string; value: number }[],
  metric: string,
  config: AnomalyDetectionConfig = {}
): DetectedAnomaly[] {
  const {
    zScoreThreshold = 2.5,
    iqrMultiplier = 1.5,
    movingAverageWindow = 7,
    minDataPoints = 14,
    sensitivityLevel = "medium",
  } = config;

  // Adjust thresholds based on sensitivity
  const sensitivityMultiplier =
    sensitivityLevel === "high" ? 0.8 : sensitivityLevel === "low" ? 1.3 : 1.0;

  if (data.length < minDataPoints) {
    return [];
  }

  // Run all detection algorithms
  const zScoreAnomalies = detectZScoreAnomalies(
    data,
    metric,
    zScoreThreshold * sensitivityMultiplier
  );

  const iqrAnomalies = detectIQRAnomalies(
    data,
    metric,
    iqrMultiplier * sensitivityMultiplier
  );

  const maAnomalies = detectMovingAverageAnomalies(
    data,
    metric,
    movingAverageWindow,
    0.3 * sensitivityMultiplier
  );

  const isolationAnomalies = detectIsolationForestAnomalies(data, metric);

  // Combine and deduplicate (prefer higher severity)
  const allAnomalies = [
    ...zScoreAnomalies,
    ...iqrAnomalies,
    ...maAnomalies,
    ...isolationAnomalies,
  ];

  // Group by date and take highest severity
  const byDate = new Map<string, DetectedAnomaly>();
  for (const anomaly of allAnomalies) {
    const existing = byDate.get(anomaly.date);
    if (!existing || anomaly.score > existing.score) {
      byDate.set(anomaly.date, anomaly);
    }
  }

  // Sort by date descending
  return Array.from(byDate.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

// ============= Database Integration =============

export async function loadMetricsForAnomalyDetection(
  orgId: string,
  metric: string,
  days: number = 90
): Promise<{ date: string; value: number }[]> {
  return withPgClient(async client => {
    const result = await client.query<{ day: Date; value: string }>(
      `SELECT day, ${metric} as value
       FROM facts_daily
       WHERE org_id = $1
         AND day >= CURRENT_DATE - make_interval(days => $2)
         AND ${metric} IS NOT NULL
       ORDER BY day ASC`,
      [orgId, days]
    );

    return result.rows.map(row => ({
      date: row.day.toISOString().slice(0, 10),
      value: parseFloat(row.value) || 0,
    }));
  });
}

export async function saveDetectedAnomalies(
  orgId: string,
  anomalies: DetectedAnomaly[]
): Promise<void> {
  if (anomalies.length === 0) return;

  await withPgClient(async client => {
    for (const anomaly of anomalies) {
      await client.query(
        `INSERT INTO detected_anomalies
         (org_id, metric, anomaly_date, value, expected_value, deviation,
          anomaly_type, severity, score, algorithm, context_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (org_id, metric, anomaly_date)
         DO UPDATE SET
           value = EXCLUDED.value,
           expected_value = EXCLUDED.expected_value,
           deviation = EXCLUDED.deviation,
           anomaly_type = EXCLUDED.anomaly_type,
           severity = EXCLUDED.severity,
           score = EXCLUDED.score,
           algorithm = EXCLUDED.algorithm,
           context_json = EXCLUDED.context_json,
           updated_at = now()`,
        [
          orgId,
          anomaly.metric,
          anomaly.date,
          anomaly.value,
          anomaly.expectedValue,
          anomaly.deviation,
          anomaly.anomalyType,
          anomaly.severity,
          anomaly.score,
          anomaly.algorithm,
          JSON.stringify(anomaly.context || {}),
        ]
      );
    }
  });
}

export async function loadRecentAnomalies(
  orgId: string,
  options: {
    metric?: string;
    severity?: AnomalySeverity;
    limit?: number;
  } = {}
): Promise<DetectedAnomaly[]> {
  return withPgClient(async client => {
    const params: unknown[] = [orgId];
    let whereClause = "org_id = $1";
    let paramIndex = 2;

    if (options.metric) {
      whereClause += ` AND metric = $${paramIndex}`;
      params.push(options.metric);
      paramIndex++;
    }

    if (options.severity) {
      whereClause += ` AND severity = $${paramIndex}`;
      params.push(options.severity);
      paramIndex++;
    }

    const result = await client.query<{
      metric: string;
      anomaly_date: Date;
      value: string;
      expected_value: string;
      deviation: string;
      anomaly_type: AnomalyType;
      severity: AnomalySeverity;
      score: number;
      algorithm: string;
      context_json: Record<string, unknown>;
    }>(
      `SELECT metric, anomaly_date, value, expected_value, deviation,
              anomaly_type, severity, score, algorithm, context_json
       FROM detected_anomalies
       WHERE ${whereClause}
       ORDER BY anomaly_date DESC
       LIMIT $${paramIndex}`,
      [...params, options.limit ?? 50]
    );

    return result.rows.map(row => ({
      metric: row.metric,
      date: row.anomaly_date.toISOString().slice(0, 10),
      value: parseFloat(row.value),
      expectedValue: parseFloat(row.expected_value),
      deviation: parseFloat(row.deviation),
      anomalyType: row.anomaly_type,
      severity: row.severity,
      score: row.score,
      algorithm: row.algorithm,
      context: row.context_json,
    }));
  });
}

// ============= Full Analysis Function =============

export async function runAnomalyDetection(
  orgId: string,
  options: {
    metrics?: string[];
    config?: AnomalyDetectionConfig;
    saveResults?: boolean;
  } = {}
): Promise<{ metric: string; anomalies: DetectedAnomaly[] }[]> {
  const {
    metrics = ["spend", "conversions", "clicks", "impressions", "revenue"],
    config = {},
    saveResults = true,
  } = options;

  const results: { metric: string; anomalies: DetectedAnomaly[] }[] = [];

  for (const metric of metrics) {
    try {
      const data = await loadMetricsForAnomalyDetection(orgId, metric, 90);
      const anomalies = detectAnomalies(data, metric, config);

      if (saveResults && anomalies.length > 0) {
        await saveDetectedAnomalies(orgId, anomalies);
      }

      results.push({ metric, anomalies });
    } catch (error) {
      console.error(`Anomaly detection failed for metric ${metric}:`, error);
      results.push({ metric, anomalies: [] });
    }
  }

  return results;
}
