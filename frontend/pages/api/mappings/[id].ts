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
  const { id } = req.query;

  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Missing or invalid mapping ID" });
  }

  const mappingId = parseInt(id, 10);
  if (isNaN(mappingId)) {
    return res.status(400).json({ error: "Invalid mapping ID" });
  }

  if (req.method === "PUT") {
    const { mapping_name, column_mapping, provider_connection_id } = req.body;

    if (!mapping_name && !column_mapping && !provider_connection_id) {
      return res.status(400).json({ error: "No fields provided for update" });
    }

    const updates: string[] = [];
    const values: (string | Record<string, string> | number | undefined)[] = [
      orgId,
      mappingId,
    ];
    let paramIndex = 3; // Start after orgId and mappingId

    if (mapping_name !== undefined) {
      updates.push(`mapping_name = $${paramIndex++}`);
      values.push(mapping_name);
    }
    if (column_mapping !== undefined) {
      updates.push(`column_mapping = $${paramIndex++}`);
      values.push(column_mapping);
    }
    if (provider_connection_id !== undefined) {
      updates.push(`provider_connection_id = $${paramIndex++}`);
      values.push(provider_connection_id);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    return withPgClient(async client => {
      try {
        const result = await client.query<ColumnMapping>(
          `UPDATE user_column_mappings
           SET ${updates.join(", ")}, updated_at = NOW()
           WHERE org_id = $1 AND id = $2
           RETURNING id, org_id, provider_connection_id, mapping_name, column_mapping, created_at, updated_at`,
          values
        );

        if (result.rows.length === 0) {
          return res
            .status(404)
            .json({ error: "Mapping not found or not authorized" });
        }
        return res.status(200).json(result.rows[0]);
      } catch (error) {
        const dbErr = error as { code?: string };
        if (dbErr.code === "23505") {
          // Unique violation
          return res.status(409).json({
            error:
              "Mapping with this name already exists for your organization.",
          });
        }
        console.error("Error updating column mapping:", error);
        return res
          .status(500)
          .json({ error: "Failed to update column mapping" });
      }
    });
  } else if (req.method === "DELETE") {
    return withPgClient(async client => {
      const result = await client.query(
        `DELETE FROM user_column_mappings
         WHERE org_id = $1 AND id = $2`,
        [orgId, mappingId]
      );

      if (result.rowCount === 0) {
        return res
          .status(404)
          .json({ error: "Mapping not found or not authorized" });
      }
      return res.status(204).end();
    });
  } else {
    res.setHeader("Allow", ["PUT", "DELETE"]);
    return res.status(405).json({ error: "Method not allowed" });
  }
}
