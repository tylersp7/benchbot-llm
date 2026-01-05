import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";

interface ApiResponse {
  success: boolean;
  data?: any;
  error?: string;
}

const sanitizeArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter(v => typeof v === "string" && v.trim().length > 0)
    .map(v => v.trim());
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  const { orgId, userId } = getAuth(req);
  if (!orgId) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }

  const pool = getPool();

  if (req.method === "GET") {
    const { reportId } = req.query;
    try {
      const { rows } = await pool.query(
        `SELECT id, report_id, title, note, tone, generated_by, created_at
         FROM analyst_notes
         WHERE org_id = $1 AND ($2::text IS NULL OR report_id = $2)
         ORDER BY created_at DESC
         LIMIT 50`,
        [orgId, typeof reportId === "string" ? reportId : null]
      );
      return res.status(200).json({ success: true, data: rows });
    } catch (error) {
      console.error("[analyst-notes] GET error", error);
      return res
        .status(500)
        .json({ success: false, error: "Failed to fetch notes" });
    }
  }

  if (req.method === "POST") {
    try {
      const {
        reportId,
        title,
        highlights,
        risks,
        recommendations,
        tone = "simple",
      } = req.body || {};

      const highlightsList = sanitizeArray(highlights);
      const risksList = sanitizeArray(risks);
      const recsList = sanitizeArray(recommendations);

      const generatedNote = buildNote({
        title,
        highlights: highlightsList,
        risks: risksList,
        recommendations: recsList,
        tone,
      });

      const { rows } = await pool.query(
        `INSERT INTO analyst_notes (org_id, report_id, title, note, tone, generated_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, report_id, title, note, tone, generated_by, created_at`,
        [
          orgId,
          reportId ?? null,
          title ?? "Analyst Note",
          generatedNote,
          tone,
          userId ?? "system",
        ]
      );

      return res.status(201).json({ success: true, data: rows[0] });
    } catch (error) {
      console.error("[analyst-notes] POST error", error);
      return res
        .status(500)
        .json({ success: false, error: "Failed to create note" });
    }
  }

  return res.status(405).json({ success: false, error: "Method not allowed" });
}

function buildNote({
  title,
  highlights,
  risks,
  recommendations,
  tone,
}: {
  title?: string;
  highlights: string[];
  risks: string[];
  recommendations: string[];
  tone: "simple" | "pro";
}): string {
  const parts: string[] = [];
  parts.push(`# ${title || "Analyst Note"}`);

  if (highlights.length) {
    parts.push("## Highlights");
    parts.push(...highlights.map(h => `- ${h}`));
  }

  if (risks.length) {
    parts.push("## Risks");
    parts.push(...risks.map(r => `- ${r}`));
  }

  if (recommendations.length) {
    parts.push("## Recommendations");
    parts.push(...recommendations.map(rec => `- ${rec}`));
  }

  if (tone === "simple") {
    parts.push("\nKeep it short and friendly.");
  } else {
    parts.push("\nProvide tactical guidance with concise bullet points.");
  }

  return parts.join("\n");
}
