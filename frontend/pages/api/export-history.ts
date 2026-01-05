/**
 * Export History API
 *
 * Lists historical exports for an organization with pagination and filtering.
 * Used to show past exports and allow re-downloads.
 */

import { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "../../lib/server/db";
import { authenticateApiRequest } from "../../lib/server/auth";
import {
  checkRateLimit,
  sendRateLimitResponse,
  setRateLimitHeaders,
} from "../../lib/redis";
import type {
  ExportHistoryRecord,
  ExportHistoryListResponse,
  ExportFormat,
  ExportStatus,
} from "../../types/schedules";

interface QueryParams {
  page?: string;
  pageSize?: string;
  format?: ExportFormat;
  status?: ExportStatus;
  startDate?: string;
  endDate?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await authenticateApiRequest(req, ["VIEWER"]);
    const { orgId } = auth;

    // Check rate limit (5 req/60s for export endpoints)
    const rateLimitResult = await checkRateLimit(
      auth.userId,
      "api/export/history"
    );
    setRateLimitHeaders(res, rateLimitResult);
    if (!rateLimitResult.allowed) {
      return sendRateLimitResponse(res, rateLimitResult);
    }

    const {
      page = "1",
      pageSize = "20",
      format,
      status,
      startDate,
      endDate,
    } = req.query as QueryParams;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
    const offset = (pageNum - 1) * size;

    return await withPgClient(async client => {
      // Build dynamic query with filters
      const conditions: string[] = ["eh.org_id = $1"];
      const params: (string | number)[] = [orgId];
      let paramIndex = 2;

      if (format && ["pdf", "xlsx", "pptx", "csv"].includes(format)) {
        conditions.push(`eh.format = $${paramIndex}`);
        params.push(format);
        paramIndex++;
      }

      if (
        status &&
        ["pending", "generating", "sent", "failed"].includes(status)
      ) {
        conditions.push(`eh.status = $${paramIndex}`);
        params.push(status);
        paramIndex++;
      }

      if (startDate) {
        conditions.push(`eh.created_at >= $${paramIndex}::timestamptz`);
        params.push(startDate);
        paramIndex++;
      }

      if (endDate) {
        conditions.push(`eh.created_at <= $${paramIndex}::timestamptz`);
        params.push(endDate);
        paramIndex++;
      }

      const whereClause = conditions.join(" AND ");

      // Get total count
      const countResult = await client.query(
        `SELECT COUNT(*) as total FROM export_history eh WHERE ${whereClause}`,
        params
      );
      const total = parseInt(countResult.rows[0]?.total || "0", 10);

      // Get paginated results with schedule name join
      params.push(size, offset);
      const result = await client.query<
        ExportHistoryRecord & { schedule_name?: string }
      >(
        `SELECT
           eh.id,
           eh.org_id,
           eh.schedule_id,
           eh.report_id,
           eh.format,
           eh.recipients,
           eh.status,
           eh.error_message,
           eh.file_size_bytes,
           eh.sent_at,
           eh.created_at,
           rs.name as schedule_name
         FROM export_history eh
         LEFT JOIN report_schedules rs ON eh.schedule_id = rs.id
         WHERE ${whereClause}
         ORDER BY eh.created_at DESC
         LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
        params
      );

      const response: ExportHistoryListResponse = {
        exports: result.rows,
        total,
        page: pageNum,
        pageSize: size,
      };

      return res.status(200).json(response);
    });
  } catch (error) {
    console.error("Export History API Error:", error);
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 500)
      .json({ error: err.message ?? "Internal server error" });
  }
}
