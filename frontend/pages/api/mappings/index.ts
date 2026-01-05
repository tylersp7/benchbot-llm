import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";

interface ColumnMapping {
  id: number;
  org_id: string;
  provider_connection_id?: string;
  mapping_name: string;
  column_mapping: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const authContext = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);

  const { orgId } = authContext;

  if (req.method === "GET") {
    return withPgClient(async client => {
      const result = await client.query<ColumnMapping>(
        `SELECT id, org_id, provider_connection_id, mapping_name, column_mapping, created_at, updated_at
         FROM user_column_mappings
         WHERE org_id = $1
         ORDER BY updated_at DESC`,
        [orgId]
      );
      return res.status(200).json(result.rows);
    });
  } else if (req.method === "POST") {
    const { mapping_name, column_mapping, provider_connection_id } = req.body;

    if (!mapping_name || !column_mapping) {
      return res
        .status(400)
        .json({ error: "Missing mapping_name or column_mapping" });
    }

    return withPgClient(async client => {
      try {
        const result = await client.query<ColumnMapping>(
          `INSERT INTO user_column_mappings (org_id, provider_connection_id, mapping_name, column_mapping)
           VALUES ($1, $2, $3, $4)
           RETURNING id, org_id, provider_connection_id, mapping_name, column_mapping, created_at, updated_at`,
          [orgId, provider_connection_id, mapping_name, column_mapping]
        );
        return res.status(201).json(result.rows[0]);
      } catch (error) {
        const dbErr = error as { code?: string };
        if (dbErr.code === "23505") {
          // Unique violation
          return res.status(409).json({
            error:
              "Mapping with this name already exists for your organization.",
          });
        }
        console.error("Error creating column mapping:", error);
        return res
          .status(500)
          .json({ error: "Failed to create column mapping" });
      }
    });
  } else {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }
}
