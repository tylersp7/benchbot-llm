import { PROVIDERS, type ProviderCategory } from "@/lib/providers-registry";
import { withPgClient } from "./db";
import type { UnifiedFact } from "./etl";
import type { PoolClient } from "pg";

export interface ColumnMappingDB {
  id: number;
  org_id: string;
  provider_connection_id?: string;
  mapping_name: string;
  column_mapping: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export const getMappingById = async (
  orgId: string,
  mappingId: number,
  client?: PoolClient
): Promise<ColumnMappingDB | null> => {
  const query = async (pgClient: PoolClient) => {
    const result = await pgClient.query<ColumnMappingDB>(
      `SELECT id, org_id, provider_connection_id, mapping_name, column_mapping, created_at, updated_at
       FROM user_column_mappings
       WHERE org_id = $1 AND id = $2`,
      [orgId, mappingId]
    );
    return result.rows[0] || null;
  };

  return client ? await query(client) : await withPgClient(query);
};

type RawMetricInsert = {
  orgId: string;
  providerId: string;
  sourceObjectType: string;
  sourceObjectId?: string | null;
  metricName: string;
  metricValue?: number | null;
  metricText?: string | null;
  metricDate: string;
  extra?: Record<string, unknown> | null;
};

type NormalizedMetricInsert = {
  orgId: string;
  date: string;
  channel: string;
  metricType: string;
  metricValue: number;
  campaign?: string | null;
  adGroup?: string | null;
  geoCode?: string | null;
  device?: string | null;
  platform?: string | null;
  sourceProviderId?: string | null;
  rawMetricIds?: number[] | null;
};

const providerIdCache = new Map<string, string>();

const PLATFORM_BY_CATEGORY: Record<ProviderCategory, string> = {
  ads: "ads",
  analytics: "analytics",
  ecommerce: "ecommerce",
  crm: "crm",
  email: "email",
  payments: "payments",
  public: "public",
  social: "social",
};

const metricFields: Array<keyof UnifiedFact> = [
  "spend",
  "impressions",
  "clicks",
  "leads",
  "conversions",
  "revenue",
];

const coerceNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
};

const getProviderMeta = (code: string) =>
  PROVIDERS.find(p => p.code === code) ?? {
    code,
    name: code,
    category: "ads" as ProviderCategory,
    auth: "public" as const,
  };

export const getProviderIdByCode = async (
  providerCode: string,
  client?: PoolClient
): Promise<string> => {
  const cached = providerIdCache.get(providerCode);
  if (cached) return cached;

  const descriptor = getProviderMeta(providerCode);
  const query = async (pgClient: PoolClient) => {
    const result = await pgClient.query<{ id: string }>(
      `INSERT INTO providers (code, name, category, auth_type)
       VALUES ($1::text, $2::text, $3::text, $4::text)
       ON CONFLICT (code) DO UPDATE
       SET name = EXCLUDED.name,
           category = EXCLUDED.category,
           auth_type = EXCLUDED.auth_type
       RETURNING id`,
      [descriptor.code, descriptor.name, descriptor.category, descriptor.auth]
    );
    return result;
  };

  const result = client ? await query(client) : await withPgClient(query);
  const id = result.rows[0]?.id;

  if (!id) {
    throw new Error(`Provider ${providerCode} missing id after upsert`);
  }
  providerIdCache.set(providerCode, id);
  return id;
};

type PreparedRawMetric = RawMetricInsert & { factIndex: number; metricName: string };

export const buildRawMetricsFromFacts = (
  facts: UnifiedFact[],
  providerId: string
): PreparedRawMetric[] => {
  const rows: PreparedRawMetric[] = [];

  facts.forEach((fact, factIndex) => {
    metricFields.forEach(metricName => {
      const rawValue = fact[metricName];
      const metricValue = coerceNumber(rawValue);
      if (metricValue === null) return;

      rows.push({
        factIndex,
        metricName,
        orgId: fact.orgId,
        providerId,
        sourceObjectType: fact.campaignId ? "campaign" : fact.accountId ? "account" : "org",
        sourceObjectId: fact.campaignId?.toString() ?? fact.accountId?.toString() ?? "",
        metricValue,
        metricDate: fact.date,
        metricText: "",
        extra: {
          accountId: fact.accountId ?? null,
          campaignId: fact.campaignId ?? null,
          uploadId: fact.uploadId ?? null,
          source: fact.source,
        },
      });
    });
  });

  return rows;
};

export const buildNormalizedMetricsFromFacts = (
  facts: UnifiedFact[],
  providerId: string,
  category: ProviderCategory,
  rawMetricIdsByFact: Record<number, Record<string, number>>
): NormalizedMetricInsert[] => {
  const platform = PLATFORM_BY_CATEGORY[category];
  const channel = (code: string) => code;
  const normalized: NormalizedMetricInsert[] = [];

  facts.forEach((fact, factIndex) => {
    metricFields.forEach(metricType => {
      const metricValue = coerceNumber(fact[metricType]);
      if (metricValue === null) return;

      const rawId = rawMetricIdsByFact[factIndex]?.[metricType];
      normalized.push({
        orgId: fact.orgId,
        date: fact.date,
        channel: channel(fact.source),
        metricType,
        metricValue,
        campaign: fact.campaignId ? fact.campaignId.toString() : "",
        platform,
        sourceProviderId: providerId,
        rawMetricIds: rawId ? [rawId] : null,
      });
    });
  });

  return normalized;
};

const persistRawMetrics = async (
  client: PoolClient,
  rows: RawMetricInsert[]
): Promise<number[]> => {
  if (!rows.length) return [];

  const values: Array<string | number | null | Record<string, unknown>> = [];
  const placeholders = rows
    .map((row, rowIndex) => {
      const start = rowIndex * 9;
      values.push(
        row.orgId,
        row.providerId,
        row.sourceObjectType,
        row.sourceObjectId ?? "",
        row.metricName,
        row.metricValue ?? null,
        row.metricText ?? "",
        row.metricDate,
        row.extra ? JSON.stringify(row.extra) : null
      );
      return `($${start + 1}, $${start + 2}, $${start + 3}, $${start + 4}, $${start + 5}, $${start + 6}, $${start + 7}, $${start + 8}, $${start + 9}::jsonb)`;
    })
    .join(", ");

  const result = await client.query<{ id: number }>(
    `
    INSERT INTO raw_imported_metrics (
      org_id,
      provider_id,
      source_object_type,
      source_object_id,
      metric_name,
      metric_value,
      metric_text,
      metric_date,
      extra
    )
    VALUES ${placeholders}
    ON CONFLICT (org_id, provider_id, metric_date, metric_name, source_object_type, source_object_id, metric_text) DO UPDATE
    SET metric_value = COALESCE(EXCLUDED.metric_value, raw_imported_metrics.metric_value),
        metric_text = COALESCE(EXCLUDED.metric_text, raw_imported_metrics.metric_text),
        extra = COALESCE(EXCLUDED.extra, raw_imported_metrics.extra)
    RETURNING id
  `,
    values
  );

  return result.rows.map(row => row.id);
};

const persistNormalizedMetrics = async (
  client: PoolClient,
  rows: NormalizedMetricInsert[]
): Promise<number> => {
  if (!rows.length) return 0;

  const values: Array<string | number | null | number[]> = [];
  const placeholders = rows
    .map((row, rowIndex) => {
      const start = rowIndex * 12;
      values.push(
        row.orgId,
        row.date,
        row.channel,
        row.metricType,
        row.metricValue,
        row.campaign ?? "",
        row.adGroup ?? "",
        row.geoCode ?? "",
        row.device ?? "",
        row.platform ?? "",
        row.sourceProviderId ?? null,
        row.rawMetricIds ?? null
      );
      return `($${start + 1}, $${start + 2}, $${start + 3}, $${start + 4}, $${start + 5}, $${start + 6}, $${start + 7}, $${start + 8}, $${start + 9}, $${start + 10}, $${start + 11}::uuid, $${start + 12}::bigint[])`;
    })
    .join(", ");

  const result = await client.query(
    `
    INSERT INTO normalized_metrics_unified (
      org_id,
      date,
      channel,
      metric_type,
      metric_value,
      campaign,
      ad_group,
      geo_code,
      device,
      platform,
      source_provider_id,
      raw_metric_ids
    )
    VALUES ${placeholders}
    ON CONFLICT (org_id, date, channel, metric_type, campaign, ad_group, geo_code, device, platform, source_provider_id)
    DO UPDATE SET
      metric_value = EXCLUDED.metric_value,
      raw_metric_ids = EXCLUDED.raw_metric_ids,
      source_provider_id = COALESCE(EXCLUDED.source_provider_id, normalized_metrics_unified.source_provider_id)
    RETURNING id
  `,
    values
  );

  return result.rowCount ?? 0;
};

export const persistRawAndNormalizedMetrics = async (
  client: PoolClient,
  sourceType: string,
  facts: UnifiedFact[]
): Promise<{ rawInserted: number; normalizedInserted: number }> => {
  if (!facts.length) return { rawInserted: 0, normalizedInserted: 0 };

  const providerId = await getProviderIdByCode(sourceType, client);
  const descriptor = getProviderMeta(sourceType);

  const preparedRaw = buildRawMetricsFromFacts(facts, providerId);
  const rawIds = await persistRawMetrics(client, preparedRaw);

  const rawMetricIdsByFact = preparedRaw.reduce<Record<number, Record<string, number>>>((acc, row, index) => {
    const rawId = rawIds[index];
    if (!rawId) return acc;
    acc[row.factIndex] = acc[row.factIndex] ?? {};
    acc[row.factIndex][row.metricName] = rawId;
    return acc;
  }, {});

  const normalizedRows = buildNormalizedMetricsFromFacts(
    facts,
    providerId,
    descriptor.category,
    rawMetricIdsByFact
  );
  const normalizedInserted = await persistNormalizedMetrics(client, normalizedRows);

  return { rawInserted: rawIds.length, normalizedInserted };
};

export const saveRawAndNormalizedMetrics = async (
  sourceType: string,
  facts: UnifiedFact[],
  orgId: string,
  mappingId?: number | null,
  client?: PoolClient
): Promise<{ rawInserted: number; normalizedInserted: number }> => {
  let processedFacts = [...facts];
  if (mappingId) {
    const mapping = await getMappingById(orgId, mappingId, client);
    if (mapping) {
      processedFacts = facts.map(fact => {
        const newFact = { ...fact };
        for (const [csvHeader, metricName] of Object.entries(mapping.column_mapping)) {
          if (newFact[csvHeader as keyof UnifiedFact] !== undefined) {
            (newFact as any)[metricName] = newFact[csvHeader as keyof UnifiedFact];
            delete newFact[csvHeader as keyof UnifiedFact];
          }
        }
        return newFact;
      });
    }
  }

  if (client) {
    return persistRawAndNormalizedMetrics(client, sourceType, processedFacts);
  }
  return withPgClient(pgClient => persistRawAndNormalizedMetrics(pgClient, sourceType, processedFacts));
};
