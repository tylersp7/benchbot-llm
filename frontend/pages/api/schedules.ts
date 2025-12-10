import { NextApiRequest, NextApiResponse } from 'next';
import { withPgClient } from '../../lib/server/db';
import { authenticateApiRequest } from '../../lib/server/auth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const auth = await authenticateApiRequest(req, ['ADMIN', 'OWNER']);
    const { orgId } = auth;

    if (req.method === 'GET') {
      return await withPgClient(async client => {
        const result = await client.query(
          `SELECT * FROM report_schedules WHERE org_id = $1 ORDER BY created_at DESC`,
          [orgId]
        );
        return res.status(200).json({ schedules: result.rows });
      });
    }

    if (req.method === 'POST') {
      const { frequency, day_of_week, day_of_month, recipients, format } = req.body;
      
      // Basic validation
      if (!frequency || !recipients || !recipients.length) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      return await withPgClient(async client => {
        const result = await client.query(
          `INSERT INTO report_schedules 
           (org_id, frequency, day_of_week, day_of_month, recipients, format)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING *`,
          [orgId, frequency, day_of_week, day_of_month, recipients, format || 'pdf']
        );
        return res.status(201).json({ schedule: result.rows[0] });
      });
    }

    if (req.method === 'DELETE') {
      const { id } = req.query;
      if (!id) return res.status(400).json({ error: "Missing ID" });

      return await withPgClient(async client => {
        await client.query(
          `DELETE FROM report_schedules WHERE id = $1 AND org_id = $2`,
          [id, orgId]
        );
        return res.status(200).json({ ok: true });
      });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: "Method not allowed" });

  } catch (error) {
    console.error("Schedule API Error:", error);
    const err = error as { status?: number; message?: string };
    return res.status(err.status ?? 500).json({ error: err.message ?? "Internal server error" });
  }
}
