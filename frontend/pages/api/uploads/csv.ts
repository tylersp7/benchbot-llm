import type { NextApiRequest, NextApiResponse } from "next";
import { IncomingForm, type File, type Files } from "formidable";
import { promises as fs } from "fs";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { withPgClient } from "@/lib/server/db";
import { ensureOrgAndUser } from "@/lib/server/identity";
import { trackServerEvent } from "@/lib/analytics";

export const config = {
  api: {
    bodyParser: false,
  },
};

const parseForm = (req: NextApiRequest) =>
  new Promise<{ fields: Record<string, unknown>; files: Files }>(
    (resolve, reject) => {
      const form = new IncomingForm({ multiples: false });
      form.parse(req, (err, fields, files) => {
        if (err) return reject(err);
        resolve({ fields, files });
      });
    }
  );

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST");
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await authenticateApiRequest(req);
    await requireAccess(auth, "ingest.upload", "write", {
      fallbackRoles: ["ANALYST"],
    });

    const { files } = await parseForm(req);
    const maybeFile = files.file as File | File[] | undefined;
    const file = Array.isArray(maybeFile) ? maybeFile[0] : maybeFile;
    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const contents = await fs.readFile(file.filepath, "utf8");
    const rows = contents.split(/\r?\n/).filter(Boolean);
    const rowsStaged = Math.max(rows.length - 1, 0);

    let uploadId: string | null = null;
    await withPgClient(async client => {
      await ensureOrgAndUser(client, auth.orgId, auth.userId);
      await client.query("BEGIN");
      try {
        const upload = await client.query<{ id: string }>(
          `INSERT INTO csv_uploads (org_id, filename, byte_size, created_by)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
          [
            auth.orgId,
            file.originalFilename ?? "upload.csv",
            file.size ?? contents.length,
            auth.userId,
          ]
        );
        uploadId = upload.rows[0]?.id ?? null;

        if (uploadId) {
          await client.query(
            `INSERT INTO csv_rows_staging (upload_id, raw_payload)
               VALUES ($1, $2)`,
            [uploadId, contents]
          );

          await client.query("SELECT * FROM merge_upload($1)", [uploadId]);
        }

        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    });

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "ingest.upload",
      resource: "upload",
      meta: { rowsStaged, uploadId },
    });

    trackServerEvent("csv_upload_succeeded", {
      orgId: auth.orgId,
      rows: rowsStaged,
    });

    return res.status(200).json({ ok: true, uploadId, rowsStaged });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
