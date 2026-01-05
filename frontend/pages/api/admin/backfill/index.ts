/**
 * Backfill API
 *
 * Manages historical data backfill jobs for connected providers.
 *
 * POST /api/admin/backfill - Start a new backfill job
 * GET /api/admin/backfill - List backfill jobs for the organization
 *
 * @module pages/api/admin/backfill/index
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import {
  createBackfillJob,
  listBackfillJobs,
  getBackfillableProviders,
  hasActiveBackfill,
  type BackfillJobPayload,
} from "@/lib/server/backfill/manager";

interface StartBackfillRequest {
  provider: string;
  startDate: string;
  endDate: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);
    await requireAccess(auth, "connector", "sync", {
      fallbackRoles: ["OWNER", "ADMIN"],
    });

    if (req.method === "GET") {
      // List backfill jobs and backfillable providers
      const [jobs, providers] = await Promise.all([
        listBackfillJobs(auth.orgId, 50),
        getBackfillableProviders(auth.orgId),
      ]);

      // Enrich jobs with payload type safety
      const enrichedJobs = jobs.map(job => ({
        ...job,
        payload: job.payload as unknown as BackfillJobPayload,
      }));

      return res.status(200).json({
        ok: true,
        jobs: enrichedJobs,
        providers,
      });
    }

    if (req.method === "POST") {
      const body = req.body as StartBackfillRequest;

      // Validate request
      if (!body.provider || !body.startDate || !body.endDate) {
        return res.status(400).json({
          error: "Missing required fields: provider, startDate, endDate",
        });
      }

      // Validate date format (YYYY-MM-DD)
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(body.startDate) || !dateRegex.test(body.endDate)) {
        return res.status(400).json({
          error: "Invalid date format. Use YYYY-MM-DD.",
        });
      }

      // Validate date range
      const start = new Date(body.startDate);
      const end = new Date(body.endDate);
      if (start >= end) {
        return res.status(400).json({
          error: "startDate must be before endDate",
        });
      }

      // Check for maximum date range (1 year)
      const maxRangeMs = 365 * 24 * 60 * 60 * 1000;
      if (end.getTime() - start.getTime() > maxRangeMs) {
        return res.status(400).json({
          error: "Date range cannot exceed 1 year",
        });
      }

      // Check if there's already an active backfill for this provider
      const hasActive = await hasActiveBackfill(auth.orgId, body.provider);
      if (hasActive) {
        return res.status(409).json({
          error: `A backfill is already running for ${body.provider}. Please wait for it to complete or cancel it.`,
        });
      }

      // Create the backfill job
      const job = await createBackfillJob({
        orgId: auth.orgId,
        provider: body.provider,
        startDate: body.startDate,
        endDate: body.endDate,
      });

      return res.status(201).json({
        ok: true,
        job: {
          ...job,
          payload: job.payload as unknown as BackfillJobPayload,
        },
      });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("[admin/backfill] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if ((error as Error).message?.includes("Forbidden")) {
      return res.status(403).json({ error: "Admin access required" });
    }

    return res.status(500).json({ error: "Internal server error" });
  }
}
