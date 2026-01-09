/**
 * Health Check API
 *
 * POST /api/free/health-check - Submit a new health check
 *
 * This is a PUBLIC endpoint - no authentication required.
 * Rate limited to prevent abuse.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { v4 as uuidv4 } from "uuid";
import { withPgClient } from "@/lib/server/db";
import {
  calculateScore,
  calculateConfidence,
} from "@/lib/health-check/scoring";
import {
  generateInsights,
  generateNextSteps,
} from "@/lib/health-check/insights";
import type {
  HealthCheckInput,
  HealthCheckResult,
  UTMParams,
  Platform,
  Industry,
  PrimaryGoal,
} from "@/types/health-check";

// Simple in-memory rate limiting (in production, use Redis)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 10; // requests per window
const RATE_WINDOW = 60 * 1000; // 1 minute

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW });
    return false;
  }

  if (entry.count >= RATE_LIMIT) {
    return true;
  }

  entry.count++;
  return false;
}

// Validation helpers
const VALID_PLATFORMS: Platform[] = ["google", "meta", "both"];
const VALID_INDUSTRIES: Industry[] = [
  "ecommerce",
  "local_services",
  "b2b",
  "saas",
  "healthcare",
  "finance",
  "education",
  "other",
];
const VALID_GOALS: PrimaryGoal[] = [
  "leads",
  "purchases",
  "calls",
  "installs",
  "awareness",
];

function validateInput(body: unknown): {
  valid: boolean;
  error?: string;
  input?: HealthCheckInput;
  email?: string;
  subscribeWeekly?: boolean;
  companyName?: string;
} {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Invalid request body" };
  }

  const data = body as Record<string, unknown>;

  // Monthly spend
  const monthlyAdSpend = Number(data.monthlyAdSpend);
  if (isNaN(monthlyAdSpend) || monthlyAdSpend < 0) {
    return { valid: false, error: "Invalid monthly ad spend" };
  }

  // Platforms
  const platforms = data.platforms as Platform[];
  if (!Array.isArray(platforms) || platforms.length === 0) {
    return { valid: false, error: "At least one platform is required" };
  }
  if (!platforms.every(p => VALID_PLATFORMS.includes(p))) {
    return { valid: false, error: "Invalid platform selection" };
  }

  // Industry
  const industry = data.industry as Industry;
  if (!VALID_INDUSTRIES.includes(industry)) {
    return { valid: false, error: "Invalid industry selection" };
  }

  // Goal
  const primaryGoal = data.primaryGoal as PrimaryGoal;
  if (!VALID_GOALS.includes(primaryGoal)) {
    return { valid: false, error: "Invalid goal selection" };
  }

  // Build input
  const input: HealthCheckInput = {
    monthlyAdSpend,
    platforms,
    industry,
    primaryGoal,
  };

  // Optional email capture
  const email = typeof data.email === "string" ? data.email.trim() : undefined;
  const subscribeWeekly = data.subscribeWeekly !== false; // Default true
  const companyName = typeof data.companyName === "string" ? data.companyName.trim() : undefined;

  // Validate email format if provided
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: "Invalid email format" };
  }

  // Optional advanced metrics
  if (data.advancedMetrics && typeof data.advancedMetrics === "object") {
    const metrics = data.advancedMetrics as Record<string, unknown>;
    input.advancedMetrics = {};

    if (typeof metrics.cpa === "number" && metrics.cpa > 0) {
      input.advancedMetrics.cpa = metrics.cpa;
    }
    if (typeof metrics.roas === "number" && metrics.roas > 0) {
      input.advancedMetrics.roas = metrics.roas;
    }
    if (typeof metrics.ctr === "number" && metrics.ctr > 0) {
      input.advancedMetrics.ctr = metrics.ctr;
    }
    if (typeof metrics.cvr === "number" && metrics.cvr > 0) {
      input.advancedMetrics.cvr = metrics.cvr;
    }
  }

  return { valid: true, input, email, subscribeWeekly, companyName };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Rate limiting
  const ip =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
    req.socket.remoteAddress ||
    "unknown";
  if (isRateLimited(ip)) {
    return res
      .status(429)
      .json({ error: "Too many requests. Please try again later." });
  }

  // Validate input
  const validation = validateInput(req.body);
  if (!validation.valid || !validation.input) {
    return res.status(400).json({ error: validation.error });
  }

  const input = validation.input;
  const { email, subscribeWeekly, companyName } = validation;

  try {
    // Calculate score and insights
    const scores = calculateScore(input);
    const confidence = calculateConfidence(input);
    const insights = generateInsights(input, scores);
    const nextSteps = generateNextSteps(input, scores);

    // Extract UTM params
    const utm = req.body.utm as UTMParams | undefined;

    // Generate ID and timestamp
    const id = uuidv4();
    const createdAt = new Date().toISOString();

    // Store in database
    await withPgClient(async client => {
      await client.query(
        `INSERT INTO public_health_checks (
          id, monthly_ad_spend, platforms, industry, primary_goal,
          metrics, score, confidence, insights, next_steps,
          email, subscribe_weekly, company_name, email_captured_at,
          utm_source, utm_medium, utm_campaign, utm_content, referrer,
          created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
        [
          id,
          input.monthlyAdSpend,
          input.platforms,
          input.industry,
          input.primaryGoal,
          input.advancedMetrics ? JSON.stringify(input.advancedMetrics) : null,
          scores.overallScore,
          confidence,
          JSON.stringify(insights),
          JSON.stringify(nextSteps),
          email || null,
          email ? subscribeWeekly : null,
          companyName || null,
          email ? createdAt : null,
          utm?.utmSource || null,
          utm?.utmMedium || null,
          utm?.utmCampaign || null,
          utm?.utmContent || null,
          utm?.referrer || null,
          createdAt,
        ]
      );
    });

    // Build response
    const result: HealthCheckResult = {
      id,
      score: scores.overallScore,
      confidence,
      insights,
      nextSteps,
      input,
      createdAt,
    };

    return res.status(200).json({
      ok: true,
      result,
      emailCaptured: !!email,
      // If email provided, let client know they can request email delivery
      emailDeliveryAvailable: !!email,
    });
  } catch (error) {
    console.error("Health check error:", error);
    return res.status(500).json({ error: "Failed to process health check" });
  }
}
