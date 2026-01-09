import { withPgClient } from "@/lib/server/db";
import { type DashboardConfig } from "@/lib/schemas/dashboard-config";
import { encryptCredentials, decryptCredentials } from "./crypto-utils";
import { getProviderIdByCode } from "./normalization";
import type { PoolClient } from "pg";
import { isObject } from "../../lib/type-guards";

/**
 * Normalizes a website URL input, extracting the canonical domain.
 * Handles various formats: example.com, www.example.com, https://example.com/path
 */
export function normalizeWebsiteUrl(input: string | undefined | null): {
  raw: string;
  canonical: string;
  domain: string;
} | null {
  if (!input || typeof input !== "string") return null;

  const raw = input.trim();
  if (!raw) return null;

  try {
    // Add protocol if missing
    const urlString = raw.match(/^https?:\/\//i) ? raw : `https://${raw}`;
    const parsed = new URL(urlString);

    // Extract domain without www prefix
    const domain = parsed.hostname.replace(/^www\./i, "").toLowerCase();

    return {
      raw,
      canonical: `https://${domain}`,
      domain,
    };
  } catch {
    // If URL parsing fails, try to extract domain from the raw string
    const domainMatch = raw.match(
      /^(?:https?:\/\/)?(?:www\.)?([a-z0-9][\w.-]*\.[a-z]{2,})/i
    );
    if (domainMatch?.[1]) {
      const domain = domainMatch[1].toLowerCase();
      return {
        raw,
        canonical: `https://${domain}`,
        domain,
      };
    }
    return null;
  }
}

export type BudgetRange = "under_500" | "500_2k" | "2k_10k" | "10k_plus";
export type PrimaryGoal =
  | "leads"
  | "sales"
  | "calls"
  | "store_visits"
  | "awareness";

export type OnboardingAnswers = {
  industry?: string;
  geography?: Record<string, unknown> | string;
  goals: string[];
  experienceLevel?: string;
  mode?: "essentials" | "pro" | "simplified" | "simple";
  qualityWarnings?: string[];
  hasForecastData?: boolean;
  // New simplified onboarding fields
  websiteUrl?: string;
  websiteDomain?: string; // Normalized domain extracted from websiteUrl
  budgetRange?: BudgetRange;
  primaryGoal?: PrimaryGoal;
  topServices?: string;
  competitors?: string[];
  successMeasure?: string;
};

export type DataSourceDescriptor = {
  sourceType: string;
  status?: "pending" | "connected" | "error" | "disconnected";
  metadata?: Record<string, unknown>;
};

export async function saveOnboardingAnswers(
  orgId: string,
  userId: string,
  answers: OnboardingAnswers
): Promise<string> {
  return withPgClient(async client => {
    const geographyValue =
      typeof answers.geography === "string"
        ? { label: answers.geography }
        : (answers.geography ?? null);

    // Normalize website URL and extract domain
    const normalizedUrl = normalizeWebsiteUrl(answers.websiteUrl);
    const websiteDomain = normalizedUrl?.domain ?? null;

    const result = await client.query<{ id: string }>(
      `INSERT INTO user_onboarding_answers (
        user_id, org_id, industry, geography, goals, experience_level, mode,
        quality_warnings, has_forecast_data, website_url, website_domain, budget_range,
        primary_goal, top_services, competitors, success_measure
      )
       VALUES ($1, $2, $3, $4::jsonb, $5::text[], $6, $7, $8::text[], $9, $10, $11, $12, $13, $14, $15::text[], $16)
       ON CONFLICT (org_id, user_id)
       DO UPDATE SET
         industry = EXCLUDED.industry,
         geography = EXCLUDED.geography,
         goals = EXCLUDED.goals,
         experience_level = EXCLUDED.experience_level,
         mode = EXCLUDED.mode,
         quality_warnings = EXCLUDED.quality_warnings,
         has_forecast_data = EXCLUDED.has_forecast_data,
         website_url = EXCLUDED.website_url,
         website_domain = EXCLUDED.website_domain,
         budget_range = EXCLUDED.budget_range,
         primary_goal = EXCLUDED.primary_goal,
         top_services = EXCLUDED.top_services,
         competitors = EXCLUDED.competitors,
         success_measure = EXCLUDED.success_measure,
         updated_at = now()
       RETURNING id`,
      [
        userId,
        orgId,
        answers.industry ?? null,
        geographyValue ? JSON.stringify(geographyValue) : null,
        answers.goals ?? [],
        answers.experienceLevel ?? null,
        answers.mode ?? null,
        answers.qualityWarnings ?? [],
        answers.hasForecastData ?? false,
        answers.websiteUrl ?? null,
        websiteDomain,
        answers.budgetRange ?? null,
        answers.primaryGoal ?? null,
        answers.topServices ?? null,
        answers.competitors ?? [],
        answers.successMeasure ?? null,
      ]
    );

    return result.rows[0]?.id;
  });
}

export async function upsertDataSources(
  orgId: string,
  descriptors: DataSourceDescriptor[]
): Promise<string[]> {
  if (!descriptors.length) return [];

  return withPgClient(async client => {
    const ids: string[] = [];
    for (const descriptor of descriptors) {
      const status = descriptor.status ?? "connected";
      const metadata = descriptor.metadata ?? {};
      const result = await client.query<{ id: string }>(
        `INSERT INTO data_sources (org_id, source_type, status, metadata_json)
         VALUES ($1, $2, $3::text, $4::jsonb)
         ON CONFLICT (org_id, source_type)
         DO UPDATE SET status = EXCLUDED.status, metadata_json = COALESCE(data_sources.metadata_json, '{}'::jsonb) || EXCLUDED.metadata_json, updated_at = now()
         RETURNING id`,
        [orgId, descriptor.sourceType, status, JSON.stringify(metadata)]
      );
      ids.push(result.rows[0]?.id);
    }
    return ids;
  });
}

export async function saveDashboardConfig(
  orgId: string,
  config: DashboardConfig
): Promise<string> {
  return withPgClient(async client => {
    const result = await client.query<{ id: string }>(
      `INSERT INTO dashboard_configs (org_id, mode, config_json, data_sources, industry, geo)
       VALUES ($1, $2, $3::jsonb, $4::text[], $5, $6)
       ON CONFLICT (org_id) DO UPDATE SET
         mode = EXCLUDED.mode,
         config_json = EXCLUDED.config_json,
         data_sources = EXCLUDED.data_sources,
         industry = EXCLUDED.industry,
         geo = EXCLUDED.geo,
         updated_at = now()
       RETURNING id`,
      [
        orgId,
        config.mode,
        JSON.stringify(config),
        config.data_sources ?? [],
        config.industry ?? null,
        config.geo ?? null,
      ]
    );

    return result.rows[0]?.id;
  });
}

export async function loadLatestOnboardingAnswers(
  orgId: string
): Promise<OnboardingAnswers | null> {
  return withPgClient(async client => {
    const result = await client.query<{
      industry: string | null;
      geography: Record<string, unknown> | null;
      goals: string[] | null;
      experience_level: string | null;
      mode: string | null;
      quality_warnings: string[] | null;
      has_forecast_data: boolean | null;
      website_url: string | null;
      website_domain: string | null;
      budget_range: string | null;
      primary_goal: string | null;
      top_services: string | null;
      competitors: string[] | null;
      success_measure: string | null;
    }>(
      `SELECT industry, geography, goals, experience_level, mode, quality_warnings, has_forecast_data,
              website_url, website_domain, budget_range, primary_goal, top_services, competitors, success_measure
         FROM user_onboarding_answers
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [orgId]
    );

    if (result.rowCount === 0) return null;

    const row = result.rows[0];
    return {
      industry: row.industry ?? undefined,
      geography: row.geography ?? undefined,
      goals: row.goals ?? [],
      experienceLevel: row.experience_level ?? undefined,
      mode: (row.mode as OnboardingAnswers["mode"]) ?? undefined,
      qualityWarnings: row.quality_warnings ?? undefined,
      hasForecastData: row.has_forecast_data ?? undefined,
      websiteUrl: row.website_url ?? undefined,
      websiteDomain: row.website_domain ?? undefined,
      budgetRange: (row.budget_range as BudgetRange) ?? undefined,
      primaryGoal: (row.primary_goal as PrimaryGoal) ?? undefined,
      topServices: row.top_services ?? undefined,
      competitors: row.competitors ?? undefined,
      successMeasure: row.success_measure ?? undefined,
    };
  });
}

export async function getActiveDataSources(orgId: string): Promise<string[]> {
  return withPgClient(async client => {
    const result = await client.query<{ source_type: string }>(
      `SELECT source_type
         FROM data_sources
        WHERE org_id = $1
          AND status IN ('connected','pending')
        ORDER BY created_at DESC`,
      [orgId]
    );
    return result.rows.map(row => row.source_type);
  });
}

export async function getDataSourceStatus(
  orgId: string
): Promise<Array<{ sourceType: string; status: string }>> {
  return withPgClient(async client => {
    const result = await client.query<{ source_type: string; status: string }>(
      `SELECT source_type, status
         FROM data_sources
        WHERE org_id = $1
        ORDER BY created_at DESC`,
      [orgId]
    );
    return result.rows.map(row => ({
      sourceType: row.source_type,
      status: row.status,
    }));
  });
}

export async function updateDataSourceCredentials(
  client: PoolClient,
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>,
  status: "connected" | "error" | "pending" = "connected"
): Promise<void> {
  const payload = { ...credentials };
  if (isObject(payload.credentials)) {
    payload.credentials = encryptCredentials(payload.credentials);
  }
  await client.query(
    `INSERT INTO data_sources (org_id, source_type, status, metadata_json)
       VALUES ($1, $2, $3::text, $4::jsonb)
       ON CONFLICT (org_id, source_type)
       DO UPDATE SET status = EXCLUDED.status, metadata_json = COALESCE(data_sources.metadata_json, '{}'::jsonb) || EXCLUDED.metadata_json, updated_at = now()`,
    [orgId, sourceType, status, JSON.stringify(payload)]
  );
  await upsertProviderConnection(
    orgId,
    sourceType,
    payload,
    dataSourceStatusToConnectionStatus(status),
    client
  );
}

export async function setDataSourceCredentials(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>,
  status: "connected" | "error" | "pending" = "connected"
): Promise<void> {
  return withPgClient(async client =>
    updateDataSourceCredentials(client, orgId, sourceType, credentials, status)
  );
}

export async function getDataSourceCredentials(
  orgId: string,
  sourceType: string
): Promise<{ credentials: Record<string, unknown>; status: string } | null> {
  return withPgClient(async client => {
    const result = await client.query<{
      metadata_json: Record<string, unknown>;
      status: string;
    }>(
      `SELECT metadata_json, status
         FROM data_sources
        WHERE org_id = $1 AND source_type = $2
        LIMIT 1`,
      [orgId, sourceType]
    );

    if (result.rowCount === 0 || !result.rows[0]) return null;

    const row = result.rows[0];
    const metadata = row.metadata_json || {};

    // Decrypt credentials if they exist and are encrypted
    let credentials: Record<string, unknown> = {};
    if (isObject(metadata.credentials)) {
      credentials = decryptCredentials(metadata.credentials);
    }

    return {
      credentials,
      status: row.status,
    };
  });
}

export async function markDataSourceError(
  orgId: string,
  sourceType: string,
  message: string,
  client?: PoolClient
): Promise<void> {
  const query = async (pgClient: PoolClient) => {
    await pgClient.query(
      `INSERT INTO data_sources (org_id, source_type, status, metadata_json)
         VALUES ($1, $2, 'error', jsonb_build_object('message', $3::text))
         ON CONFLICT (org_id, source_type)
         DO UPDATE SET status = 'error', metadata_json = jsonb_build_object('message', $3::text), updated_at = now()`,
      [orgId, sourceType, message]
    );
    await setProviderConnectionStatus(orgId, sourceType, "error", pgClient);
  };

  if (client) {
    await query(client);
  } else {
    await withPgClient(query);
  }
}

const dataSourceStatusToConnectionStatus = (
  status: "connected" | "error" | "pending"
): "active" | "error" | "pending" => {
  if (status === "connected") return "active";
  if (status === "pending") return "pending";
  return "error";
};

const upsertProviderConnection = async (
  orgId: string,
  sourceType: string,
  authPayload: Record<string, unknown>,
  status: "active" | "error" | "pending",
  client?: PoolClient
): Promise<void> => {
  const providerId = await getProviderIdByCode(sourceType, client);
  const query = async (pgClient: PoolClient) =>
    pgClient.query(
      `INSERT INTO org_provider_connections (org_id, provider_id, auth_payload, status)
         VALUES ($1, $2, $3::jsonb, $4::text)
         ON CONFLICT (org_id, provider_id)
         DO UPDATE SET auth_payload = EXCLUDED.auth_payload, status = EXCLUDED.status, updated_at = now()`,
      [orgId, providerId, JSON.stringify(authPayload), status]
    );

  if (client) {
    await query(client);
  } else {
    await withPgClient(query);
  }
};

const setProviderConnectionStatus = async (
  orgId: string,
  sourceType: string,
  status: "active" | "error" | "pending" | "disconnected",
  client?: PoolClient
): Promise<void> => {
  const providerId = await getProviderIdByCode(sourceType, client);
  const query = async (pgClient: PoolClient) =>
    pgClient.query(
      `UPDATE org_provider_connections
         SET status = $1, updated_at = now()
       WHERE org_id = $2 AND provider_id = $3`,
      [status, orgId, providerId]
    );

  if (client) {
    await query(client);
  } else {
    await withPgClient(query);
  }
};

export async function updateOnboardingQualityMetadata(
  orgId: string,
  params: { qualityWarnings?: string[]; hasForecastData?: boolean }
): Promise<void> {
  const updates: string[] = [];
  const values: unknown[] = [];

  if (params.qualityWarnings !== undefined) {
    values.push(params.qualityWarnings);
    updates.push(`quality_warnings = $${values.length}::text[]`);
  }
  if (params.hasForecastData !== undefined) {
    values.push(params.hasForecastData);
    updates.push(`has_forecast_data = $${values.length}`);
  }

  if (!updates.length) return;

  await withPgClient(client =>
    client.query(
      `UPDATE user_onboarding_answers
         SET ${updates.join(", ")}
       WHERE id = (
         SELECT id FROM user_onboarding_answers
          WHERE org_id = $${values.length + 1}
          ORDER BY created_at DESC
          LIMIT 1
       )`,
      [...values, orgId]
    )
  );
}
