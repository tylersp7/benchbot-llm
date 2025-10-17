import { withPgClient } from "./client";
import { ensureOrgRecord } from "./identity";

export type QualityScope = "org" | "account" | "campaign" | "metric";
export type QualitySeverity = "info" | "warn" | "block";

export const addDataQualityFlag = async (args: {
  orgId: string;
  scope: QualityScope;
  scopeId?: number | null;
  metric?: string | null;
  periodStart: string;
  periodEnd: string;
  severity: QualitySeverity;
  reason: string;
}): Promise<void> => {
  await withPgClient(async client => {
    await ensureOrgRecord(client, args.orgId, null, null);
    await client.query(
      `INSERT INTO data_quality_flags (
         org_id, scope, scope_id, metric, period_start, period_end, severity, reason
       )
       VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8)`
      , [
        args.orgId,
        args.scope,
        args.scopeId ?? null,
        args.metric ?? null,
        args.periodStart,
        args.periodEnd,
        args.severity,
        args.reason,
      ]
    );
  });
};

export const upsertAttributionRule = async (args: {
  orgId: string;
  pattern: Record<string, unknown>;
  channel: string;
  priority?: number;
}): Promise<number> => {
  return withPgClient(async client => {
    await ensureOrgRecord(client, args.orgId, null, null);
    const result = await client.query<{ id: number }>(
      `INSERT INTO attribution_rules (org_id, pattern, channel, priority)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [args.orgId, args.pattern, args.channel, args.priority ?? 100]
    );
    return result.rows[0].id;
  });
};

export const upsertFxRate = async (args: {
  asOf: string;
  fromCcy: string;
  toCcy: string;
  rate: number;
}): Promise<void> => {
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO fx_rates (as_of, from_ccy, to_ccy, rate)
       VALUES ($1::date, $2, $3, $4)
       ON CONFLICT (as_of, from_ccy, to_ccy)
       DO UPDATE SET rate = EXCLUDED.rate`,
      [args.asOf, args.fromCcy.toUpperCase(), args.toCcy.toUpperCase(), args.rate]
    );
  });
};

export const logCostAdjustment = async (args: {
  orgId: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  kind: "platform_fee" | "agency_fee" | "tooling" | "rebate";
  percentage?: number | null;
  flat?: number | null;
  note?: string | null;
}): Promise<void> => {
  await withPgClient(async client => {
    await ensureOrgRecord(client, args.orgId, null, null);
    await client.query(
      `INSERT INTO cost_adjustments (
         org_id, effective_from, effective_to, kind, percentage, flat, note
       )
       VALUES ($1, $2::date, $3::date, $4, $5, $6, $7)`
      , [
        args.orgId,
        args.effectiveFrom,
        args.effectiveTo ?? null,
        args.kind,
        args.percentage ?? null,
        args.flat ?? null,
        args.note ?? null,
      ]
    );
  });
};
