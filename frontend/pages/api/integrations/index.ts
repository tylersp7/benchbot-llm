import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '../../../lib/server/auth';
import { withPgClient } from '../../../lib/server/db';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const auth = await authenticateApiRequest(req, ['ADMIN', 'OWNER']);
    const { orgId } = auth;

    if (req.method === 'GET') {
      return await withPgClient(async client => {
        const result = await client.query(
          `SELECT * FROM data_sources WHERE org_id = $1`,
          [orgId]
        );
        return res.status(200).json({ sources: result.rows });
      });
    }

    if (req.method === 'POST') {
      const { type, config } = req.body;
      
      // Mock OAuth/Connection logic
      // In real app, this would exchange tokens, etc.
      
      return await withPgClient(async client => {
        await client.query(
          `INSERT INTO data_sources (org_id, type, config, status, last_synced_at)
           VALUES ($1, $2, $3, 'active', NOW())
           ON CONFLICT (org_id, type) 
           DO UPDATE SET config = $3, status = 'active', updated_at = NOW()`,
          [orgId, type, config || {}]
        );
        return res.status(200).json({ success: true });
      });
    }
    
    if (req.method === 'DELETE') {
        const { type } = req.body;
        return await withPgClient(async client => {
            await client.query(
                `DELETE FROM data_sources WHERE org_id = $1 AND type = $2`,
                [orgId, type]
            );
            return res.status(200).json({ success: true });
        });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: "Method not allowed" });

  } catch (error) {
    console.error("Integrations API Error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}
