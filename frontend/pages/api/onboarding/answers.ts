import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";
import { invalidateOrgCache } from "@/lib/redis";
import { z } from "zod";
import { isDatabaseError, isTransientDatabaseError } from "@/lib/server/api-types";

/**
 * Onboarding error codes for structured error responses
 */
export type OnboardingErrorCode =
  | "VALIDATION_ERROR"
  | "MISSING_REQUIRED_FIELD"
  | "INVALID_FIELD_VALUE"
  | "DATABASE_ERROR"
  | "DATABASE_TRANSIENT"
  | "AUTH_ERROR"
  | "NO_ORGANIZATION";

interface OnboardingApiResponse {
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
  /** Structured error code for client handling */
  code?: OnboardingErrorCode;
  /** Field that caused the error (for field-level validation) */
  field?: string;
  /** Safe message to display to users */
  message_safe?: string;
  /** Detailed validation errors (for multiple field errors) */
  validation_errors?: Array<{ field: string; message: string }>;
}

/**
 * Zod schema for onboarding answers validation
 */
const onboardingAnswersSchema = z.object({
  industry: z.string().nullable().optional(),
  geography: z.union([z.record(z.unknown()), z.null()]).optional(),
  goals: z.array(z.string()).default([]),
  experienceLevel: z.enum(["beginner", "intermediate", "advanced"]).nullable().optional(),
  mode: z.enum(["essentials", "pro"]).nullable().optional(),
  websiteUrl: z.string().nullable().optional(),
  budgetRange: z.string().nullable().optional(),
  primaryGoal: z.string().nullable().optional(),
  topServices: z.string().nullable().optional(),
  competitors: z.array(z.string()).default([]),
  successMeasure: z.string().nullable().optional(),
});

/**
 * Ensures the org and user exist in the database before onboarding.
 * This handles the race condition where a user completes onboarding
 * before the Clerk webhook has synced the org/user to the database.
 */
async function ensureOrgAndUserExist(
  pool: ReturnType<typeof getPool>,
  orgId: string,
  userId: string
): Promise<void> {
  // Ensure org exists (minimal record - webhook will update with full details)
  await pool.query(
    `INSERT INTO orgs (org_id, name, slug)
     VALUES ($1, $2, $3)
     ON CONFLICT (org_id) DO NOTHING`,
    [orgId, `Organization ${orgId.slice(-6)}`, `org-${orgId.slice(-8)}`]
  );

  // Ensure user exists (minimal record - webhook will update with full details)
  await pool.query(
    `INSERT INTO user_profiles (user_id, email, name)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId, null, null]
  );
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<OnboardingApiResponse>
) {
  const { orgId, userId } = getAuth(req);

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: "Please sign in to continue",
      code: "AUTH_ERROR",
      message_safe: "Please sign in to continue",
    });
  }

  if (!orgId) {
    return res.status(403).json({
      success: false,
      error: 'Please create or select an organization to continue.',
      code: "NO_ORGANIZATION",
      message_safe: 'Please create or select an organization. Click your profile icon and select "Create Organization".',
    });
  }

  const pool = getPool();

  if (req.method === "GET") {
    try {
      const { rows } = await pool.query(
        `SELECT org_id, user_id, industry, geography, goals, experience_level, mode,
                website_url, budget_range, primary_goal, top_services, competitors, success_measure,
                created_at
         FROM user_onboarding_answers
         WHERE org_id = $1 AND user_id = $2
         LIMIT 1`,
        [orgId, userId]
      );
      return res.status(200).json({ success: true, data: rows[0] ?? null });
    } catch (error) {
      console.error("[onboarding/answers] GET error", error);

      // Check for transient database errors
      if (isDatabaseError(error) && isTransientDatabaseError(error)) {
        return res.status(503).json({
          success: false,
          error: "Database temporarily unavailable",
          code: "DATABASE_TRANSIENT",
          message_safe: "We're experiencing a temporary issue. Please try again in a moment.",
        });
      }

      return res.status(500).json({
        success: false,
        error: "Failed to fetch answers",
        code: "DATABASE_ERROR",
        message_safe: "Unable to load your saved answers. Please refresh the page.",
      });
    }
  }

  if (req.method === "POST") {
    // Validate request body with Zod
    const parseResult = onboardingAnswersSchema.safeParse(req.body || {});

    if (!parseResult.success) {
      const validationErrors = parseResult.error.errors.map(err => ({
        field: err.path.join("."),
        message: err.message,
      }));

      console.warn("[onboarding/answers] Validation failed:", validationErrors);

      return res.status(400).json({
        success: false,
        error: "Invalid form data",
        code: "VALIDATION_ERROR",
        field: validationErrors[0]?.field,
        message_safe: `Please check your ${validationErrors[0]?.field || "form"} and try again.`,
        validation_errors: validationErrors,
      });
    }

    const {
      industry,
      geography,
      goals,
      experienceLevel,
      mode,
      websiteUrl,
      budgetRange,
      primaryGoal,
      topServices,
      competitors,
      successMeasure,
    } = parseResult.data;

    try {
      // Ensure org and user exist before inserting onboarding answers
      // This handles race conditions with Clerk webhooks
      await ensureOrgAndUserExist(pool, orgId, userId);

      // Geography must be JSON stringified since it's a JSONB column
      const geographyJson =
        geography !== null && geography !== undefined
          ? JSON.stringify(geography)
          : null;

      // Atomic upsert using ON CONFLICT - eliminates race conditions
      const { rows } = await pool.query(
        `INSERT INTO user_onboarding_answers (
           org_id, user_id, industry, geography, goals, experience_level, mode,
           website_url, budget_range, primary_goal, top_services, competitors, success_measure
         )
         VALUES ($1, $2, $3, $4::jsonb, $5::text[], $6, $7, $8, $9, $10, $11, $12::text[], $13)
         ON CONFLICT (org_id, user_id) DO UPDATE SET
           industry = EXCLUDED.industry,
           geography = EXCLUDED.geography,
           goals = EXCLUDED.goals,
           experience_level = EXCLUDED.experience_level,
           mode = EXCLUDED.mode,
           website_url = EXCLUDED.website_url,
           budget_range = EXCLUDED.budget_range,
           primary_goal = EXCLUDED.primary_goal,
           top_services = EXCLUDED.top_services,
           competitors = EXCLUDED.competitors,
           success_measure = EXCLUDED.success_measure,
           updated_at = now()
         RETURNING org_id, user_id, industry, geography, goals, experience_level, mode,
                   website_url, budget_range, primary_goal, top_services, competitors, success_measure,
                   created_at`,
        [
          orgId,
          userId,
          industry ?? null,
          geographyJson,
          goals,
          experienceLevel ?? null,
          mode ?? null,
          websiteUrl ?? null,
          budgetRange ?? null,
          primaryGoal ?? null,
          topServices ?? null,
          competitors,
          successMeasure ?? null,
        ]
      );

      // Invalidate Redis cache since onboarding data affects goal progress and alerts
      invalidateOrgCache(orgId).catch(err => {
        console.warn("[onboarding/answers] Failed to invalidate cache:", err);
      });

      return res.status(200).json({ success: true, data: rows[0] });
    } catch (error) {
      console.error("[onboarding/answers] POST error", error);

      // Check for transient database errors (retryable)
      if (isDatabaseError(error) && isTransientDatabaseError(error)) {
        return res.status(503).json({
          success: false,
          error: "Database temporarily unavailable",
          code: "DATABASE_TRANSIENT",
          message_safe: "We're experiencing a temporary issue. Your answers are saved locally - please try again in a moment.",
        });
      }

      // Check for specific database constraint violations
      if (isDatabaseError(error)) {
        if (error.code === "23505") {
          // Unique violation - shouldn't happen with upsert but handle gracefully
          return res.status(409).json({
            success: false,
            error: "Duplicate entry detected",
            code: "DATABASE_ERROR",
            message_safe: "Your answers may have already been saved. Please refresh the page.",
          });
        }
        if (error.code === "23503") {
          // Foreign key violation
          return res.status(400).json({
            success: false,
            error: "Invalid reference",
            code: "DATABASE_ERROR",
            message_safe: "There was an issue with your organization. Please try signing out and back in.",
          });
        }
        if (error.code === "22P02") {
          // Invalid text representation (e.g., bad enum value)
          return res.status(400).json({
            success: false,
            error: "Invalid data format",
            code: "INVALID_FIELD_VALUE",
            message_safe: "One of your selections was invalid. Please review your answers and try again.",
          });
        }
      }

      // Generic database error
      return res.status(500).json({
        success: false,
        error: "Failed to save answers",
        code: "DATABASE_ERROR",
        message_safe: "We couldn't save your answers. Your data is saved locally - please try again.",
      });
    }
  }

  return res.status(405).json({
    success: false,
    error: "Method not allowed",
    code: "VALIDATION_ERROR",
    message_safe: "Invalid request method",
  });
}
