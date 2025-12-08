import { withPgClient } from "@/lib/server/db";
import { type DashboardConfig } from "@/lib/schemas/dashboard-config";

export type OnboardingAnswers = {
  industry?: string;
  geography?: Record<string, unknown> | string;
  goals: string[];
  experienceLevel?: string;
  mode?: "essentials" | "pro" | "simplified";
  qualityWarnings?: string[];
  hasForecastData?: boolean;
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
    const result = await client.query<{ id: string }>(
      `INSERT INTO user_onboarding_answers (user_id, org_id, industry, geography, goals, experience_level, mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        userId,
        orgId,
        answers.industry ?? null,
        typeof answers.geography === "string"
          ? { label: answers.geography }
          : (answers.geography ?? null),
        answers.goals ?? [],
        answers.experienceLevel ?? null,
        answers.mode ?? null,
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
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (org_id, source_type)
         DO UPDATE SET status = EXCLUDED.status, metadata_json = COALESCE(data_sources.metadata_json, '{}'::jsonb) || EXCLUDED.metadata_json, updated_at = now()
         RETURNING id`,
        [orgId, descriptor.sourceType, status, metadata]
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
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        orgId,
        config.mode,
        config,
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
  }>(
      `SELECT industry, geography, goals, experience_level, mode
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
      qualityWarnings: undefined,
      hasForecastData: undefined,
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

export async function setDataSourceCredentials(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>,
  status: "connected" | "error" = "connected"
): Promise<void> {
  return withPgClient(async client => {
    await client.query(
      `INSERT INTO data_sources (org_id, source_type, status, metadata_json)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (org_id, source_type)
         DO UPDATE SET status = EXCLUDED.status, metadata_json = COALESCE(data_sources.metadata_json, '{}'::jsonb) || EXCLUDED.metadata_json, updated_at = now()`,
      [orgId, sourceType, status, credentials]
    );
  });
}

export async function markDataSourceError(
  orgId: string,
  sourceType: string,
  message: string
): Promise<void> {
  return withPgClient(async client => {
    await client.query(
      `INSERT INTO data_sources (org_id, source_type, status, metadata_json)
         VALUES ($1, $2, 'error', jsonb_build_object('message', $3))
         ON CONFLICT (org_id, source_type)
         DO UPDATE SET status = 'error', metadata_json = jsonb_build_object('message', $3), updated_at = now()`,
      [orgId, sourceType, message]
    );
  });
}
