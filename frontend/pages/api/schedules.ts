import { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "../../lib/server/db";
import { authenticateApiRequest } from "../../lib/server/auth";
import type {
  ReportSchedule,
  ReportScheduleFormData,
} from "../../types/schedules";

// Validation helpers
function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateTimeOfDay(time: string): boolean {
  return /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(time);
}

function validateScheduleInput(
  body: Partial<ReportScheduleFormData>
): string | null {
  const { frequency, recipients, time_of_day, day_of_week, day_of_month } =
    body;

  if (!frequency || !["daily", "weekly", "monthly"].includes(frequency)) {
    return "Invalid frequency. Must be daily, weekly, or monthly.";
  }

  if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return "At least one recipient email is required.";
  }

  const invalidEmails = recipients.filter(e => !validateEmail(e));
  if (invalidEmails.length > 0) {
    return `Invalid email address(es): ${invalidEmails.join(", ")}`;
  }

  if (time_of_day && !validateTimeOfDay(time_of_day)) {
    return "Invalid time format. Use HH:MM (24-hour format).";
  }

  if (
    frequency === "weekly" &&
    (day_of_week === undefined || day_of_week < 0 || day_of_week > 6)
  ) {
    return "Weekly schedules require day_of_week (0-6, Sunday-Saturday).";
  }

  if (
    frequency === "monthly" &&
    (day_of_month === undefined || day_of_month < 1 || day_of_month > 31)
  ) {
    return "Monthly schedules require day_of_month (1-31).";
  }

  return null;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    const { orgId } = auth;

    // GET: List all schedules for org
    if (req.method === "GET") {
      return await withPgClient(async client => {
        const result = await client.query<ReportSchedule>(
          `SELECT * FROM report_schedules WHERE org_id = $1 ORDER BY created_at DESC`,
          [orgId]
        );
        return res.status(200).json({
          schedules: result.rows,
          total: result.rowCount,
        });
      });
    }

    // POST: Create new schedule
    if (req.method === "POST") {
      const {
        name,
        frequency,
        day_of_week,
        day_of_month,
        time_of_day,
        timezone,
        recipients,
        format,
        is_active,
      } = req.body;

      const validationError = validateScheduleInput(req.body);
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      return await withPgClient(async client => {
        const result = await client.query<ReportSchedule>(
          `INSERT INTO report_schedules
           (org_id, name, frequency, day_of_week, day_of_month, time_of_day, timezone, recipients, format, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *`,
          [
            orgId,
            name || null,
            frequency,
            frequency === "weekly" ? day_of_week : null,
            frequency === "monthly" ? day_of_month : null,
            time_of_day || "09:00",
            timezone || "UTC",
            recipients,
            format || "pdf",
            is_active !== false,
          ]
        );
        return res.status(201).json({ schedule: result.rows[0] });
      });
    }

    // PUT: Update entire schedule
    if (req.method === "PUT") {
      const { id } = req.query;
      if (!id || typeof id !== "string") {
        return res.status(400).json({ error: "Missing schedule ID" });
      }

      const {
        name,
        frequency,
        day_of_week,
        day_of_month,
        time_of_day,
        timezone,
        recipients,
        format,
        is_active,
      } = req.body;

      const validationError = validateScheduleInput(req.body);
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      return await withPgClient(async client => {
        const result = await client.query<ReportSchedule>(
          `UPDATE report_schedules
           SET name = $3, frequency = $4, day_of_week = $5, day_of_month = $6,
               time_of_day = $7, timezone = $8, recipients = $9, format = $10, is_active = $11
           WHERE id = $1 AND org_id = $2
           RETURNING *`,
          [
            id,
            orgId,
            name || null,
            frequency,
            frequency === "weekly" ? day_of_week : null,
            frequency === "monthly" ? day_of_month : null,
            time_of_day || "09:00",
            timezone || "UTC",
            recipients,
            format || "pdf",
            is_active !== false,
          ]
        );

        if (result.rowCount === 0) {
          return res.status(404).json({ error: "Schedule not found" });
        }

        return res.status(200).json({ schedule: result.rows[0] });
      });
    }

    // PATCH: Toggle active status or partial update
    if (req.method === "PATCH") {
      const { id } = req.query;
      if (!id || typeof id !== "string") {
        return res.status(400).json({ error: "Missing schedule ID" });
      }

      const { is_active } = req.body;

      if (typeof is_active !== "boolean") {
        return res.status(400).json({ error: "is_active must be a boolean" });
      }

      return await withPgClient(async client => {
        const result = await client.query<ReportSchedule>(
          `UPDATE report_schedules
           SET is_active = $3
           WHERE id = $1 AND org_id = $2
           RETURNING *`,
          [id, orgId, is_active]
        );

        if (result.rowCount === 0) {
          return res.status(404).json({ error: "Schedule not found" });
        }

        return res.status(200).json({ schedule: result.rows[0] });
      });
    }

    // DELETE: Remove schedule
    if (req.method === "DELETE") {
      const { id } = req.query;
      if (!id || typeof id !== "string") {
        return res.status(400).json({ error: "Missing schedule ID" });
      }

      return await withPgClient(async client => {
        const result = await client.query(
          `DELETE FROM report_schedules WHERE id = $1 AND org_id = $2`,
          [id, orgId]
        );

        if (result.rowCount === 0) {
          return res.status(404).json({ error: "Schedule not found" });
        }

        return res.status(200).json({ ok: true });
      });
    }

    res.setHeader("Allow", "GET, POST, PUT, PATCH, DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Schedule API Error:", error);
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 500)
      .json({ error: err.message ?? "Internal server error" });
  }
}
