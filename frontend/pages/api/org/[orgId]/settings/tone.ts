/**
 * API endpoint for managing org-level GPT tone settings.
 *
 * GET: Fetch current tone configuration
 * PUT: Update tone configuration (Pro/Enterprise only)
 * DELETE: Reset to plan defaults
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import {
  getOrgToneConfig,
  saveOrgToneConfig,
  resetOrgToneConfig,
  TONE_PRESETS,
} from "@/lib/server/tone-config";
import { getFeatureFlags } from "@/lib/feature-flags";
import type { GPTToneConfig, GPTTone } from "@/lib/feature-flags";

interface SuccessResponse {
  success: true;
  data: {
    tone: GPTTone;
    maxLength: "brief" | "standard" | "detailed";
    includeEmoji: boolean;
    actionOriented: boolean;
    canCustomize: boolean;
    presets: typeof TONE_PRESETS;
  };
}

interface ErrorResponse {
  success: false;
  error: string;
}

type ResponseData = SuccessResponse | ErrorResponse;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ResponseData>
) {
  const { userId, orgId: authOrgId, orgRole } = getAuth(req);

  if (!userId) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }

  const { orgId } = req.query;
  if (typeof orgId !== "string") {
    return res.status(400).json({ success: false, error: "Invalid org ID" });
  }

  // Verify user has access to this org
  if (authOrgId !== orgId) {
    return res.status(403).json({ success: false, error: "Forbidden" });
  }

  // Get plan tier from org metadata (simplified for now)
  const planTier = "pro"; // In production, fetch from org metadata

  // Check if tone customization is enabled
  const flags = getFeatureFlags(planTier);
  const canCustomize = flags.enableToneCustomization;

  try {
    switch (req.method) {
      case "GET": {
        const config = await getOrgToneConfig(orgId, planTier);
        return res.status(200).json({
          success: true,
          data: {
            ...config,
            canCustomize,
            presets: TONE_PRESETS,
          },
        });
      }

      case "PUT": {
        if (!canCustomize) {
          return res.status(403).json({
            success: false,
            error: "Tone customization requires Pro or Enterprise plan",
          });
        }

        // Only admins can change settings
        if (orgRole !== "admin") {
          return res.status(403).json({
            success: false,
            error: "Only organization admins can change tone settings",
          });
        }

        const body = req.body as Partial<GPTToneConfig> & { preset?: string };

        // Handle preset selection
        if (body.preset && body.preset in TONE_PRESETS) {
          const presetConfig = TONE_PRESETS[body.preset];
          const saved = await saveOrgToneConfig(orgId, presetConfig);
          return res.status(200).json({
            success: true,
            data: {
              tone: saved.tone,
              maxLength: saved.maxLength,
              includeEmoji: saved.includeEmoji,
              actionOriented: saved.actionOriented,
              canCustomize,
              presets: TONE_PRESETS,
            },
          });
        }

        // Handle custom configuration
        const customConfig: Partial<GPTToneConfig> = {};
        if (
          body.tone &&
          ["formal", "conversational", "concise"].includes(body.tone)
        ) {
          customConfig.tone = body.tone;
        }
        if (
          body.maxLength &&
          ["brief", "standard", "detailed"].includes(body.maxLength)
        ) {
          customConfig.maxLength = body.maxLength;
        }
        if (typeof body.includeEmoji === "boolean") {
          customConfig.includeEmoji = body.includeEmoji;
        }
        if (typeof body.actionOriented === "boolean") {
          customConfig.actionOriented = body.actionOriented;
        }

        const saved = await saveOrgToneConfig(orgId, customConfig);
        return res.status(200).json({
          success: true,
          data: {
            tone: saved.tone,
            maxLength: saved.maxLength,
            includeEmoji: saved.includeEmoji,
            actionOriented: saved.actionOriented,
            canCustomize,
            presets: TONE_PRESETS,
          },
        });
      }

      case "DELETE": {
        if (!canCustomize) {
          return res.status(403).json({
            success: false,
            error: "Tone customization requires Pro or Enterprise plan",
          });
        }

        if (orgRole !== "admin") {
          return res.status(403).json({
            success: false,
            error: "Only organization admins can reset tone settings",
          });
        }

        await resetOrgToneConfig(orgId);

        // Return plan defaults
        const defaultConfig = flags.defaultTone;
        return res.status(200).json({
          success: true,
          data: {
            ...defaultConfig,
            canCustomize,
            presets: TONE_PRESETS,
          },
        });
      }

      default:
        res.setHeader("Allow", ["GET", "PUT", "DELETE"]);
        return res.status(405).json({
          success: false,
          error: `Method ${req.method} not allowed`,
        });
    }
  } catch (error) {
    console.error("Tone settings API error:", error);
    return res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
}
