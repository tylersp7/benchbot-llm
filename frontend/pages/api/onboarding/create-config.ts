import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import { buildDashboardConfig } from "@/lib/server/dashboard-generator";
import {
  saveDashboardConfig,
  saveOnboardingAnswers,
  upsertDataSources,
  type DataSourceDescriptor,
} from "@/lib/server/onboarding-config";
import { getNormalizedCoverage } from "@/lib/server/coverage";
import { isDatabaseError, isTransientDatabaseError } from "@/lib/server/api-types";

interface CreateConfigResponse {
  ok?: boolean;
  onboardingId?: string;
  dashboardConfigId?: string;
  config?: Record<string, unknown>;
  error?: string;
  code?: string;
  message_safe?: string;
  validation_errors?: Array<{ field: string; message: string }>;
}

const onboardingSchema = z.object({
  industry: z.string().optional(),
  geography: z.string().optional(),
  goals: z.array(z.string()).min(1).max(8),
  experienceLevel: z.string().optional(),
  mode: z.enum(["essentials", "pro", "simplified"]).optional(),
  dataSources: z.array(z.string()).optional(),
  qualityWarnings: z.array(z.string()).optional(),
  hasForecastData: z.boolean().optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CreateConfigResponse>
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed",
      code: "VALIDATION_ERROR",
      message_safe: "Invalid request method",
    });
  }

  try {
    const auth = await requireAuthOrg(req);

    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      const validationErrors = parsed.error.errors.map(err => ({
        field: err.path.join("."),
        message: err.message,
      }));
      return res.status(400).json({
        error: "Invalid request",
        code: "VALIDATION_ERROR",
        message_safe: `Please check your ${validationErrors[0]?.field || "form"} and try again.`,
        validation_errors: validationErrors,
      });
    }

    const payload = parsed.data;
    const resolvedMode = payload.mode ?? "essentials";

    const normalizedCoverage = await getNormalizedCoverage(auth.orgId);

    const dashboardConfig = buildDashboardConfig({
      industry: payload.industry,
      geography: payload.geography,
      goals: payload.goals,
      experienceLevel: payload.experienceLevel,
      dataSources: payload.dataSources ?? [],
      mode: resolvedMode,
      qualityWarnings: payload.qualityWarnings,
      hasForecastData: payload.hasForecastData,
      normalizedCoverage,
    });

    const dataSourceDescriptors: DataSourceDescriptor[] = (
      payload.dataSources ?? []
    ).map(source => ({
      sourceType: source,
      status: "connected",
      metadata: { via: "onboarding" },
    }));

    const [onboardingId, dashboardConfigId] = await Promise.all([
      saveOnboardingAnswers(auth.orgId, auth.userId, {
        industry: payload.industry,
        geography: payload.geography,
        goals: payload.goals,
        experienceLevel: payload.experienceLevel,
        mode: resolvedMode,
        qualityWarnings: payload.qualityWarnings,
        hasForecastData: payload.hasForecastData,
      }),
      (async () => {
        await upsertDataSources(auth.orgId, dataSourceDescriptors);
        return saveDashboardConfig(auth.orgId, dashboardConfig);
      })(),
    ]);

    return res.status(200).json({
      ok: true,
      onboardingId,
      dashboardConfigId,
      config: dashboardConfig,
    });
  } catch (error) {
    console.error("[onboarding/create-config] failed", error);

    // Check for transient database errors (retryable)
    if (isDatabaseError(error) && isTransientDatabaseError(error)) {
      return res.status(503).json({
        error: "Database temporarily unavailable",
        code: "DATABASE_TRANSIENT",
        message_safe: "We're experiencing a temporary issue. Your answers are saved locally - please try again in a moment.",
      });
    }

    // Check for specific database constraint violations
    if (isDatabaseError(error)) {
      if (error.code === "23505") {
        return res.status(409).json({
          error: "Configuration already exists",
          code: "DATABASE_ERROR",
          message_safe: "Your configuration may have already been saved. Please refresh the page.",
        });
      }
      if (error.code === "23503") {
        return res.status(400).json({
          error: "Invalid reference",
          code: "DATABASE_ERROR",
          message_safe: "There was an issue with your organization. Please try signing out and back in.",
        });
      }
    }

    // Auth errors
    const status = (error as { status?: number }).status ?? 500;
    if (status === 401) {
      return res.status(401).json({
        error: "Not authenticated",
        code: "AUTH_ERROR",
        message_safe: "Please sign in to continue.",
      });
    }
    if (status === 403) {
      return res.status(403).json({
        error: "No organization",
        code: "NO_ORGANIZATION",
        message_safe: 'Please create or select an organization. Click your profile icon and select "Create Organization".',
      });
    }

    // Generic error
    return res.status(500).json({
      error: "Failed to create configuration",
      code: "DATABASE_ERROR",
      message_safe: "We couldn't save your configuration. Your data is saved locally - please try again.",
    });
  }
}
