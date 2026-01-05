import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg, requireRole } from "@/lib/server/auth";
import { handleOrgContextError } from "@/lib/server/tenancy";
import { withPgClient } from "@/lib/server/db";

export interface SeasonalEvent {
  id?: string;
  name: string;
  startDate: string; // MM-DD format or ISO date
  endDate: string;
  impactFactor: number; // multiplier (e.g., 1.3 = 30% increase, 0.8 = 20% decrease)
  impact: "very_high" | "high" | "moderate" | "low";
  category: string;
  recurring: boolean; // true = repeats yearly
  enabled: boolean;
}

const DEFAULT_US_EVENTS: Omit<SeasonalEvent, "id">[] = [
  {
    name: "Black Friday / Cyber Monday",
    startDate: "11-23",
    endDate: "11-30",
    impactFactor: 1.5,
    impact: "very_high",
    category: "retail_peak",
    recurring: true,
    enabled: true,
  },
  {
    name: "Christmas Week",
    startDate: "12-18",
    endDate: "12-26",
    impactFactor: 1.4,
    impact: "high",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "Thanksgiving",
    startDate: "11-22",
    endDate: "11-28",
    impactFactor: 1.3,
    impact: "high",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "New Year",
    startDate: "12-28",
    endDate: "01-03",
    impactFactor: 0.8,
    impact: "moderate",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "Valentine's Day",
    startDate: "02-10",
    endDate: "02-14",
    impactFactor: 1.2,
    impact: "moderate",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "Mother's Day Week",
    startDate: "05-05",
    endDate: "05-12",
    impactFactor: 1.25,
    impact: "high",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "Father's Day Week",
    startDate: "06-10",
    endDate: "06-17",
    impactFactor: 1.15,
    impact: "moderate",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "Back to School",
    startDate: "08-01",
    endDate: "08-31",
    impactFactor: 1.15,
    impact: "moderate",
    category: "seasonal",
    recurring: true,
    enabled: true,
  },
  {
    name: "Summer Slowdown",
    startDate: "06-01",
    endDate: "08-15",
    impactFactor: 0.9,
    impact: "low",
    category: "seasonal",
    recurring: true,
    enabled: false, // Off by default since it varies by industry
  },
  {
    name: "Prime Day",
    startDate: "07-11",
    endDate: "07-12",
    impactFactor: 1.3,
    impact: "high",
    category: "retail_peak",
    recurring: true,
    enabled: true,
  },
  {
    name: "Memorial Day",
    startDate: "05-25",
    endDate: "05-31",
    impactFactor: 1.15,
    impact: "moderate",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
  {
    name: "Labor Day",
    startDate: "09-01",
    endDate: "09-07",
    impactFactor: 1.1,
    impact: "moderate",
    category: "holiday",
    recurring: true,
    enabled: true,
  },
];

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const paramOrgId = Array.isArray(req.query.orgId)
    ? req.query.orgId[0]
    : req.query.orgId;

  // GET: Any authenticated org member can read
  if (req.method === "GET") {
    let orgId: string;
    try {
      const ctx = await requireAuthOrg(req);
      orgId = ctx.orgId;
    } catch (error) {
      handleOrgContextError(error, res);
      return;
    }

    if (paramOrgId !== orgId) {
      return res.status(403).json({ error: "Forbidden: Org ID mismatch" });
    }

    try {
      const events = await withPgClient(async client => {
        // Check if org has custom events configured
        const result = await client.query<{
          id: string;
          name: string;
          start_date: string;
          end_date: string;
          impact_factor: string;
          impact: string;
          category: string;
          recurring: boolean;
          enabled: boolean;
        }>(
          `SELECT id, name, start_date, end_date, impact_factor, impact, category, recurring, enabled
           FROM org_seasonal_events
           WHERE org_id = $1
           ORDER BY start_date`,
          [orgId]
        );

        if (result.rows.length > 0) {
          return result.rows.map(row => ({
            id: row.id,
            name: row.name,
            startDate: row.start_date,
            endDate: row.end_date,
            impactFactor: parseFloat(row.impact_factor),
            impact: row.impact as SeasonalEvent["impact"],
            category: row.category,
            recurring: row.recurring,
            enabled: row.enabled,
          }));
        }

        // Return defaults if no custom events
        return null;
      });

      return res.status(200).json({
        events:
          events ||
          DEFAULT_US_EVENTS.map((e, i) => ({ ...e, id: `default-${i}` })),
        isDefault: events === null,
      });
    } catch (error) {
      console.error("Failed to retrieve seasonality settings:", error);
      return res
        .status(500)
        .json({ error: "Failed to retrieve seasonality settings" });
    }
  }

  // POST/PUT/DELETE: Require admin/owner role
  let orgId: string;
  try {
    const ctx = await requireRole(req, ["ADMIN", "OWNER"]);
    orgId = ctx.orgId;
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  if (paramOrgId !== orgId) {
    return res.status(403).json({ error: "Forbidden: Org ID mismatch" });
  }

  // POST: Save all events (replace)
  if (req.method === "POST") {
    const { events } = req.body as { events: SeasonalEvent[] };

    if (!Array.isArray(events)) {
      return res.status(400).json({ error: "Invalid events format" });
    }

    try {
      await withPgClient(async client => {
        // Delete existing events for this org
        await client.query(
          `DELETE FROM org_seasonal_events WHERE org_id = $1`,
          [orgId]
        );

        // Insert new events
        for (const event of events) {
          await client.query(
            `INSERT INTO org_seasonal_events
             (org_id, name, start_date, end_date, impact_factor, impact, category, recurring, enabled)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              orgId,
              event.name,
              event.startDate,
              event.endDate,
              event.impactFactor,
              event.impact,
              event.category,
              event.recurring,
              event.enabled,
            ]
          );
        }
      });

      return res
        .status(200)
        .json({ message: "Seasonality settings saved successfully" });
    } catch (error) {
      console.error("Failed to save seasonality settings:", error);
      return res
        .status(500)
        .json({ error: "Failed to save seasonality settings" });
    }
  }

  // PUT: Update single event
  if (req.method === "PUT") {
    const { event } = req.body as { event: SeasonalEvent };

    if (!event || !event.id) {
      return res.status(400).json({ error: "Invalid event format" });
    }

    try {
      await withPgClient(async client => {
        await client.query(
          `UPDATE org_seasonal_events
           SET name = $2, start_date = $3, end_date = $4, impact_factor = $5,
               impact = $6, category = $7, recurring = $8, enabled = $9
           WHERE id = $1 AND org_id = $10`,
          [
            event.id,
            event.name,
            event.startDate,
            event.endDate,
            event.impactFactor,
            event.impact,
            event.category,
            event.recurring,
            event.enabled,
            orgId,
          ]
        );
      });

      return res.status(200).json({ message: "Event updated successfully" });
    } catch (error) {
      console.error("Failed to update event:", error);
      return res.status(500).json({ error: "Failed to update event" });
    }
  }

  // DELETE: Remove single event
  if (req.method === "DELETE") {
    const { eventId } = req.body as { eventId: string };

    if (!eventId) {
      return res.status(400).json({ error: "Missing eventId" });
    }

    try {
      await withPgClient(async client => {
        await client.query(
          `DELETE FROM org_seasonal_events WHERE id = $1 AND org_id = $2`,
          [eventId, orgId]
        );
      });

      return res.status(200).json({ message: "Event deleted successfully" });
    } catch (error) {
      console.error("Failed to delete event:", error);
      return res.status(500).json({ error: "Failed to delete event" });
    }
  }

  res.setHeader("Allow", ["GET", "POST", "PUT", "DELETE"]);
  return res.status(405).end(`Method ${req.method} Not Allowed`);
}
