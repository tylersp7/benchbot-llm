import { randomUUID } from "crypto";
import { withPgClient } from "@/lib/server/db";

// Types
export interface ABExperiment {
  id: string;
  orgId: string;
  name: string;
  description?: string;
  hypothesis?: string;
  primaryMetric: string;
  secondaryMetrics: string[];
  controlName: string;
  variantName: string;
  controlAllocation: number;
  variantAllocation: number;
  confidenceLevel: number;
  minimumDetectableEffect?: number;
  minimumSampleSize?: number;
  startDate?: string;
  endDate?: string;
  status: "draft" | "running" | "paused" | "completed" | "archived";
  winner?: "control" | "variant" | "inconclusive" | null;
  isSignificant?: boolean;
  pValue?: number;
  liftPercentage?: number;
  confidenceIntervalLow?: number;
  confidenceIntervalHigh?: number;
  tags: string[];
  platform?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExperimentObservation {
  id: string;
  experimentId: string;
  date: string;
  variant: "control" | "variant";
  visitors: number;
  conversions: number;
  revenue: number;
  conversionRate: number;
  revenuePerVisitor: number;
  additionalMetrics?: Record<string, number>;
}

export interface ExperimentResults {
  control: {
    visitors: number;
    conversions: number;
    revenue: number;
    conversionRate: number;
    revenuePerVisitor: number;
  };
  variant: {
    visitors: number;
    conversions: number;
    revenue: number;
    conversionRate: number;
    revenuePerVisitor: number;
  };
  statistics: {
    lift: number;
    liftPercentage: number;
    pValue: number;
    isSignificant: boolean;
    confidenceInterval: [number, number];
    recommendedAction: string;
    sampleSizeReached: boolean;
    daysRunning: number;
  };
}

// ============ Statistical Functions ============

// Normal distribution CDF approximation (Abramowitz and Stegun)
function normalCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);

  const t = 1.0 / (1.0 + p * x);
  const y =
    1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1.0 + sign * y);
}

// Two-proportion z-test
function twoProportionZTest(
  conversions1: number,
  visitors1: number,
  conversions2: number,
  visitors2: number
): { zScore: number; pValue: number } {
  if (visitors1 === 0 || visitors2 === 0) {
    return { zScore: 0, pValue: 1 };
  }

  const p1 = conversions1 / visitors1;
  const p2 = conversions2 / visitors2;

  // Pooled proportion
  const pooledP = (conversions1 + conversions2) / (visitors1 + visitors2);
  const pooledSE = Math.sqrt(
    pooledP * (1 - pooledP) * (1 / visitors1 + 1 / visitors2)
  );

  if (pooledSE === 0) {
    return { zScore: 0, pValue: 1 };
  }

  const zScore = (p2 - p1) / pooledSE;

  // Two-tailed p-value
  const pValue = 2 * (1 - normalCDF(Math.abs(zScore)));

  return { zScore, pValue };
}

// Confidence interval for difference in proportions
function proportionConfidenceInterval(
  conversions1: number,
  visitors1: number,
  conversions2: number,
  visitors2: number,
  confidenceLevel: number = 0.95
): [number, number] {
  if (visitors1 === 0 || visitors2 === 0) {
    return [0, 0];
  }

  const p1 = conversions1 / visitors1;
  const p2 = conversions2 / visitors2;
  const diff = p2 - p1;

  // Standard error of difference
  const se = Math.sqrt(
    (p1 * (1 - p1)) / visitors1 + (p2 * (1 - p2)) / visitors2
  );

  // Z-score for confidence level (e.g., 1.96 for 95%)
  const zMap: Record<number, number> = {
    0.9: 1.645,
    0.95: 1.96,
    0.99: 2.576,
  };
  const z = zMap[confidenceLevel] ?? 1.96;

  return [diff - z * se, diff + z * se];
}

// Calculate sample size needed for given MDE
export function calculateRequiredSampleSize(
  baselineConversionRate: number,
  minimumDetectableEffect: number,
  confidenceLevel: number = 0.95,
  power: number = 0.8
): number {
  // Z-scores for confidence and power
  const zAlpha =
    confidenceLevel === 0.95 ? 1.96 : confidenceLevel === 0.99 ? 2.576 : 1.645;
  const zBeta = power === 0.8 ? 0.84 : power === 0.9 ? 1.28 : 0.84;

  const p1 = baselineConversionRate;
  const p2 = baselineConversionRate * (1 + minimumDetectableEffect);

  const numerator = Math.pow(
    zAlpha * Math.sqrt(2 * p1 * (1 - p1)) +
      zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)),
    2
  );
  const denominator = Math.pow(p2 - p1, 2);

  return Math.ceil(numerator / denominator);
}

// ============ CRUD Operations ============

export async function createExperiment(
  orgId: string,
  params: {
    name: string;
    description?: string;
    hypothesis?: string;
    primaryMetric: string;
    secondaryMetrics?: string[];
    controlName?: string;
    variantName?: string;
    controlAllocation?: number;
    variantAllocation?: number;
    confidenceLevel?: number;
    minimumDetectableEffect?: number;
    platform?: string;
    tags?: string[];
    createdBy?: string;
  }
): Promise<string> {
  const id = randomUUID();

  await withPgClient(async client => {
    await client.query(
      `INSERT INTO ab_experiments
       (id, org_id, name, description, hypothesis, primary_metric, secondary_metrics,
        control_name, variant_name, control_allocation, variant_allocation,
        confidence_level, minimum_detectable_effect, platform, tags, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        id,
        orgId,
        params.name,
        params.description ?? null,
        params.hypothesis ?? null,
        params.primaryMetric,
        params.secondaryMetrics ?? [],
        params.controlName ?? "Control",
        params.variantName ?? "Variant",
        params.controlAllocation ?? 50,
        params.variantAllocation ?? 50,
        params.confidenceLevel ?? 0.95,
        params.minimumDetectableEffect ?? null,
        params.platform ?? null,
        params.tags ?? [],
        params.createdBy ?? null,
      ]
    );

    // Log creation event
    await client.query(
      `INSERT INTO ab_experiment_events (experiment_id, org_id, event_type, user_id)
       VALUES ($1, $2, 'created', $3)`,
      [id, orgId, params.createdBy ?? null]
    );
  });

  return id;
}

export async function updateExperiment(
  orgId: string,
  experimentId: string,
  params: Partial<{
    name: string;
    description: string;
    hypothesis: string;
    primaryMetric: string;
    secondaryMetrics: string[];
    controlName: string;
    variantName: string;
    controlAllocation: number;
    variantAllocation: number;
    confidenceLevel: number;
    minimumDetectableEffect: number;
    status: string;
    platform: string;
    tags: string[];
  }>
): Promise<void> {
  await withPgClient(async client => {
    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    const addUpdate = (column: string, value: unknown) => {
      if (value !== undefined) {
        updates.push(`${column} = $${paramIndex++}`);
        values.push(value);
      }
    };

    addUpdate("name", params.name);
    addUpdate("description", params.description);
    addUpdate("hypothesis", params.hypothesis);
    addUpdate("primary_metric", params.primaryMetric);
    addUpdate("secondary_metrics", params.secondaryMetrics);
    addUpdate("control_name", params.controlName);
    addUpdate("variant_name", params.variantName);
    addUpdate("control_allocation", params.controlAllocation);
    addUpdate("variant_allocation", params.variantAllocation);
    addUpdate("confidence_level", params.confidenceLevel);
    addUpdate("minimum_detectable_effect", params.minimumDetectableEffect);
    addUpdate("status", params.status);
    addUpdate("platform", params.platform);
    addUpdate("tags", params.tags);

    if (updates.length > 0) {
      values.push(experimentId, orgId);
      await client.query(
        `UPDATE ab_experiments SET ${updates.join(", ")} WHERE id = $${paramIndex++} AND org_id = $${paramIndex}`,
        values
      );
    }
  });
}

export async function startExperiment(
  orgId: string,
  experimentId: string,
  userId?: string
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `UPDATE ab_experiments SET status = 'running', start_date = NOW()
       WHERE id = $1 AND org_id = $2 AND status = 'draft'`,
      [experimentId, orgId]
    );

    await client.query(
      `INSERT INTO ab_experiment_events (experiment_id, org_id, event_type, user_id)
       VALUES ($1, $2, 'started', $3)`,
      [experimentId, orgId, userId ?? null]
    );
  });
}

export async function completeExperiment(
  orgId: string,
  experimentId: string,
  winner: "control" | "variant" | "inconclusive",
  userId?: string
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `UPDATE ab_experiments SET status = 'completed', end_date = NOW(), winner = $3
       WHERE id = $1 AND org_id = $2`,
      [experimentId, orgId, winner]
    );

    await client.query(
      `INSERT INTO ab_experiment_events (experiment_id, org_id, event_type, event_data, user_id)
       VALUES ($1, $2, 'completed', $3, $4)`,
      [experimentId, orgId, JSON.stringify({ winner }), userId ?? null]
    );
  });
}

export async function fetchExperiment(
  orgId: string,
  experimentId: string
): Promise<ABExperiment | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT * FROM ab_experiments WHERE id = $1 AND org_id = $2`,
      [experimentId, orgId]
    );

    if (result.rows.length === 0) return null;

    return mapRowToExperiment(result.rows[0]);
  });
}

export async function fetchExperiments(
  orgId: string,
  options: {
    status?: string;
    platform?: string;
    limit?: number;
  } = {}
): Promise<ABExperiment[]> {
  const { status, platform, limit = 50 } = options;

  return withPgClient(async client => {
    const conditions = ["org_id = $1"];
    const values: unknown[] = [orgId];
    let paramIndex = 2;

    if (status) {
      conditions.push(`status = $${paramIndex++}`);
      values.push(status);
    }
    if (platform) {
      conditions.push(`platform = $${paramIndex++}`);
      values.push(platform);
    }

    values.push(limit);

    const result = await client.query(
      `SELECT * FROM ab_experiments
       WHERE ${conditions.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT $${paramIndex}`,
      values
    );

    return result.rows.map(mapRowToExperiment);
  });
}

function mapRowToExperiment(row: Record<string, unknown>): ABExperiment {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    name: row.name as string,
    description: row.description as string | undefined,
    hypothesis: row.hypothesis as string | undefined,
    primaryMetric: row.primary_metric as string,
    secondaryMetrics: row.secondary_metrics as string[],
    controlName: row.control_name as string,
    variantName: row.variant_name as string,
    controlAllocation: row.control_allocation as number,
    variantAllocation: row.variant_allocation as number,
    confidenceLevel: parseFloat(row.confidence_level as string),
    minimumDetectableEffect: row.minimum_detectable_effect
      ? parseFloat(row.minimum_detectable_effect as string)
      : undefined,
    minimumSampleSize: row.minimum_sample_size as number | undefined,
    startDate: row.start_date
      ? (row.start_date as Date).toISOString()
      : undefined,
    endDate: row.end_date ? (row.end_date as Date).toISOString() : undefined,
    status: row.status as ABExperiment["status"],
    winner: row.winner as ABExperiment["winner"],
    isSignificant: row.is_significant as boolean | undefined,
    pValue: row.p_value ? parseFloat(row.p_value as string) : undefined,
    liftPercentage: row.lift_percentage
      ? parseFloat(row.lift_percentage as string)
      : undefined,
    confidenceIntervalLow: row.confidence_interval_low
      ? parseFloat(row.confidence_interval_low as string)
      : undefined,
    confidenceIntervalHigh: row.confidence_interval_high
      ? parseFloat(row.confidence_interval_high as string)
      : undefined,
    tags: row.tags as string[],
    platform: row.platform as string | undefined,
    createdBy: row.created_by as string | undefined,
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

// ============ Observations ============

export async function addObservation(
  orgId: string,
  experimentId: string,
  params: {
    date: string;
    variant: "control" | "variant";
    visitors: number;
    conversions: number;
    revenue?: number;
    additionalMetrics?: Record<string, number>;
  }
): Promise<void> {
  await withPgClient(async client => {
    // Use accumulation on conflict to prevent data loss from multiple observations
    // Visitors, conversions, and revenue are summed
    // additionalMetrics: numeric values are summed, non-numeric values use COALESCE (new takes precedence)
    //
    // FIX for observation accumulation bug:
    // Previously used `||` which overwrites duplicate keys, causing data loss when
    // multiple observations occur on the same (experiment_id, date, variant) tuple.
    // Now we properly accumulate numeric values in additionalMetrics using jsonb_object_agg.
    await client.query(
      `INSERT INTO ab_experiment_observations
       (experiment_id, org_id, date, variant, visitors, conversions, revenue, additional_metrics)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (experiment_id, date, variant) DO UPDATE SET
         visitors = ab_experiment_observations.visitors + EXCLUDED.visitors,
         conversions = ab_experiment_observations.conversions + EXCLUDED.conversions,
         revenue = ab_experiment_observations.revenue + EXCLUDED.revenue,
         additional_metrics = (
           SELECT COALESCE(
             jsonb_object_agg(
               key,
               CASE
                 -- Both values are numeric: sum them
                 WHEN jsonb_typeof(existing.value) = 'number' AND jsonb_typeof(incoming.value) = 'number'
                 THEN to_jsonb((existing.value::text)::numeric + (incoming.value::text)::numeric)
                 -- Only incoming is numeric or both are non-numeric: use incoming (EXCLUDED takes precedence)
                 WHEN incoming.value IS NOT NULL THEN incoming.value
                 -- Only existing has value: keep it
                 ELSE existing.value
               END
             ),
             '{}'::jsonb
           )
           FROM (
             SELECT key, value FROM jsonb_each(ab_experiment_observations.additional_metrics)
           ) AS existing
           FULL OUTER JOIN (
             SELECT key, value FROM jsonb_each(EXCLUDED.additional_metrics)
           ) AS incoming USING (key)
         )`,
      [
        experimentId,
        orgId,
        params.date,
        params.variant,
        params.visitors,
        params.conversions,
        params.revenue ?? 0,
        params.additionalMetrics
          ? JSON.stringify(params.additionalMetrics)
          : "{}",
      ]
    );
  });
}

export async function fetchObservations(
  orgId: string,
  experimentId: string
): Promise<ExperimentObservation[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT * FROM ab_experiment_observations
       WHERE experiment_id = $1 AND org_id = $2
       ORDER BY date ASC, variant ASC`,
      [experimentId, orgId]
    );

    return result.rows.map(row => ({
      id: row.id,
      experimentId: row.experiment_id,
      date: row.date.toISOString().split("T")[0],
      variant: row.variant,
      visitors: row.visitors,
      conversions: row.conversions,
      revenue: parseFloat(row.revenue),
      conversionRate: parseFloat(row.conversion_rate),
      revenuePerVisitor: parseFloat(row.revenue_per_visitor),
      additionalMetrics: row.additional_metrics,
    }));
  });
}

// ============ Results Calculation ============

export async function calculateExperimentResults(
  orgId: string,
  experimentId: string
): Promise<ExperimentResults | null> {
  return withPgClient(async client => {
    const experiment = await fetchExperiment(orgId, experimentId);
    if (!experiment) return null;

    // Aggregate observations by variant
    const result = await client.query(
      `SELECT
         variant,
         SUM(visitors) as total_visitors,
         SUM(conversions) as total_conversions,
         SUM(revenue) as total_revenue
       FROM ab_experiment_observations
       WHERE experiment_id = $1 AND org_id = $2
       GROUP BY variant`,
      [experimentId, orgId]
    );

    const controlData = result.rows.find(r => r.variant === "control") || {
      total_visitors: 0,
      total_conversions: 0,
      total_revenue: 0,
    };
    const variantData = result.rows.find(r => r.variant === "variant") || {
      total_visitors: 0,
      total_conversions: 0,
      total_revenue: 0,
    };

    const controlVisitors = parseInt(controlData.total_visitors);
    const controlConversions = parseInt(controlData.total_conversions);
    const controlRevenue = parseFloat(controlData.total_revenue);

    const variantVisitors = parseInt(variantData.total_visitors);
    const variantConversions = parseInt(variantData.total_conversions);
    const variantRevenue = parseFloat(variantData.total_revenue);

    const controlCR =
      controlVisitors > 0 ? controlConversions / controlVisitors : 0;
    const variantCR =
      variantVisitors > 0 ? variantConversions / variantVisitors : 0;

    // Calculate statistics
    const { pValue } = twoProportionZTest(
      controlConversions,
      controlVisitors,
      variantConversions,
      variantVisitors
    );

    const ci = proportionConfidenceInterval(
      controlConversions,
      controlVisitors,
      variantConversions,
      variantVisitors,
      experiment.confidenceLevel
    );

    const lift = variantCR - controlCR;
    const liftPercentage =
      controlCR > 0 ? ((variantCR - controlCR) / controlCR) * 100 : 0;
    const isSignificant = pValue < 1 - experiment.confidenceLevel;

    // Calculate days running
    const startDate = experiment.startDate
      ? new Date(experiment.startDate)
      : new Date();
    const endDate = experiment.endDate
      ? new Date(experiment.endDate)
      : new Date();
    const daysRunning = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Check sample size
    const requiredSampleSize = experiment.minimumDetectableEffect
      ? calculateRequiredSampleSize(
          controlCR || 0.05,
          experiment.minimumDetectableEffect,
          experiment.confidenceLevel
        )
      : 1000;
    const sampleSizeReached =
      controlVisitors + variantVisitors >= requiredSampleSize * 2;

    // Recommended action
    let recommendedAction = "Continue collecting data";
    if (isSignificant && sampleSizeReached) {
      if (variantCR > controlCR) {
        recommendedAction = `Implement ${experiment.variantName} - it shows ${liftPercentage.toFixed(1)}% improvement`;
      } else {
        recommendedAction = `Keep ${experiment.controlName} - variant underperforms`;
      }
    } else if (!sampleSizeReached) {
      recommendedAction = `Need ${requiredSampleSize * 2 - controlVisitors - variantVisitors} more visitors for statistical power`;
    }

    // Update experiment with results
    await client.query(
      `UPDATE ab_experiments SET
         is_significant = $3,
         p_value = $4,
         lift_percentage = $5,
         confidence_interval_low = $6,
         confidence_interval_high = $7
       WHERE id = $1 AND org_id = $2`,
      [
        experimentId,
        orgId,
        isSignificant,
        pValue,
        liftPercentage,
        ci[0] * 100,
        ci[1] * 100,
      ]
    );

    return {
      control: {
        visitors: controlVisitors,
        conversions: controlConversions,
        revenue: controlRevenue,
        conversionRate: controlCR,
        revenuePerVisitor:
          controlVisitors > 0 ? controlRevenue / controlVisitors : 0,
      },
      variant: {
        visitors: variantVisitors,
        conversions: variantConversions,
        revenue: variantRevenue,
        conversionRate: variantCR,
        revenuePerVisitor:
          variantVisitors > 0 ? variantRevenue / variantVisitors : 0,
      },
      statistics: {
        lift,
        liftPercentage,
        pValue,
        isSignificant,
        confidenceInterval: ci,
        recommendedAction,
        sampleSizeReached,
        daysRunning,
      },
    };
  });
}
