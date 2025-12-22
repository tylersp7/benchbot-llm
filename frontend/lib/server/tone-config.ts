/**
 * Org-level GPT tone configuration service.
 *
 * Allows Pro/Enterprise orgs to customize AI response tone,
 * length, and style preferences.
 */

import { withPgClient } from "./db";
import type { GPTToneConfig, GPTTone } from "../feature-flags";
import { getFeatureFlags, buildToneInstructions } from "../feature-flags";

export interface OrgToneSettings extends GPTToneConfig {
  orgId: string;
  updatedAt: string;
}

const DEFAULT_ORG_TONE: GPTToneConfig = {
  tone: "conversational",
  maxLength: "brief",
  includeEmoji: false,
  actionOriented: true,
};

/**
 * Fetch the tone configuration for an org.
 * Falls back to plan-level defaults if not customized.
 */
export async function getOrgToneConfig(
  orgId: string,
  planTier?: string
): Promise<GPTToneConfig> {
  const customConfig = await withPgClient(async (client) => {
    const result = await client.query<{
      tone: GPTTone;
      max_length: "brief" | "standard" | "detailed";
      include_emoji: boolean;
      action_oriented: boolean;
    }>(
      `SELECT tone, max_length, include_emoji, action_oriented
       FROM org_tone_settings
       WHERE org_id = $1`,
      [orgId]
    );

    if (result.rowCount === 0) return null;

    const row = result.rows[0];
    return {
      tone: row.tone,
      maxLength: row.max_length,
      includeEmoji: row.include_emoji,
      actionOriented: row.action_oriented,
    };
  });

  if (customConfig) {
    return customConfig;
  }

  // Fall back to plan-level defaults
  const flags = getFeatureFlags(planTier || null);
  return flags.defaultTone;
}

/**
 * Save custom tone settings for an org.
 * Requires Pro/Enterprise plan.
 */
export async function saveOrgToneConfig(
  orgId: string,
  config: Partial<GPTToneConfig>
): Promise<OrgToneSettings> {
  // Merge with defaults
  const current = await getOrgToneConfig(orgId);
  const merged: GPTToneConfig = {
    ...current,
    ...config,
  };

  const result = await withPgClient(async (client) => {
    // Upsert the tone settings
    const upsert = await client.query<{
      org_id: string;
      tone: GPTTone;
      max_length: "brief" | "standard" | "detailed";
      include_emoji: boolean;
      action_oriented: boolean;
      updated_at: string;
    }>(
      `INSERT INTO org_tone_settings (org_id, tone, max_length, include_emoji, action_oriented, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (org_id) DO UPDATE SET
         tone = EXCLUDED.tone,
         max_length = EXCLUDED.max_length,
         include_emoji = EXCLUDED.include_emoji,
         action_oriented = EXCLUDED.action_oriented,
         updated_at = NOW()
       RETURNING org_id, tone, max_length, include_emoji, action_oriented, updated_at::text`,
      [
        orgId,
        merged.tone,
        merged.maxLength,
        merged.includeEmoji,
        merged.actionOriented,
      ]
    );

    return upsert.rows[0];
  });

  return {
    orgId: result.org_id,
    tone: result.tone,
    maxLength: result.max_length,
    includeEmoji: result.include_emoji,
    actionOriented: result.action_oriented,
    updatedAt: result.updated_at,
  };
}

/**
 * Delete custom tone settings for an org.
 * Will revert to plan-level defaults.
 */
export async function resetOrgToneConfig(orgId: string): Promise<void> {
  await withPgClient(async (client) => {
    await client.query(
      `DELETE FROM org_tone_settings WHERE org_id = $1`,
      [orgId]
    );
  });
}

/**
 * Get the full system prompt modifier for an org's tone settings.
 * Used by analyst-notes-llm.ts and ask-analyst.ts
 */
export async function getOrgToneInstructions(
  orgId: string,
  planTier?: string
): Promise<string> {
  const config = await getOrgToneConfig(orgId, planTier);
  return buildToneInstructions(config);
}

/**
 * Tone presets for quick selection in the UI
 */
export const TONE_PRESETS: Record<string, GPTToneConfig> = {
  executive: {
    tone: "formal",
    maxLength: "brief",
    includeEmoji: false,
    actionOriented: true,
  },
  friendly: {
    tone: "conversational",
    maxLength: "standard",
    includeEmoji: true,
    actionOriented: true,
  },
  detailed: {
    tone: "formal",
    maxLength: "detailed",
    includeEmoji: false,
    actionOriented: true,
  },
  minimal: {
    tone: "concise",
    maxLength: "brief",
    includeEmoji: false,
    actionOriented: false,
  },
};
