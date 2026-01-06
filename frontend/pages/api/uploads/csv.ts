import type { NextApiRequest, NextApiResponse } from "next";
import { IncomingForm, type File, type Files } from "formidable";
import { promises as fs } from "fs";
import Papa from "papaparse";
import crypto from "crypto";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { withPgClient } from "@/lib/server/db";
import { ensureOrgAndUser } from "@/lib/server/identity";
import { trackServerEvent } from "@/lib/analytics";
import { createLogger } from "@/lib/logger";

const logger = createLogger("csv-upload-api");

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
    const parsed = Papa.parse<Record<string, string>>(contents, {
      header: true,
      skipEmptyLines: true,
    });

    if (parsed.errors.length > 0) {
      logger.error("CSV parsing errors", undefined, {
        context: { errors: parsed.errors },
      });
      return res.status(400).json({
        error: "Invalid CSV format",
        details: parsed.errors,
      });
    }

    const rows = parsed.data || [];
    const headerFields = parsed.meta.fields || [];
    const headerHash = crypto
      .createHash("sha1")
      .update(headerFields.join(","))
      .digest("hex");
    const rowsStaged = rows.length;

    let uploadId: string | null = null;
    await withPgClient(async client => {
      await ensureOrgAndUser(client, auth.orgId, auth.userId);
      await client.query("BEGIN");
      try {
        const upload = await client.query<{ id: string }>(
          `INSERT INTO csv_uploads (org_id, user_id, source, filename, bytes, header_hash, row_count)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
          [
            auth.orgId,
            auth.userId,
            "csv",
            file.originalFilename ?? "upload.csv",
            file.size ?? contents.length,
            headerHash,
            rowsStaged,
          ]
        );
        uploadId = upload.rows[0]?.id ?? null;

        if (uploadId) {
          const currentUploadId = uploadId;
          const values: Array<string> = [];
          const params: Array<string | number | Record<string, string>> = [];

          rows.forEach((row, index) => {
            const rowHash = crypto
              .createHash("sha1")
              .update(JSON.stringify(row))
              .digest("hex");
            params.push(currentUploadId, index + 1, rowHash, row);
            const paramOffset = params.length - 3;
            values.push(
              `($${paramOffset}, $${paramOffset + 1}, $${paramOffset + 2}, $${paramOffset + 3})`
            );
          });

          if (values.length > 0) {
            await client.query(
              `INSERT INTO csv_rows_staging (upload_id, row_index, row_hash, data)
                 VALUES ${values.join(", ")}`,
              params
            );
          }

          await client.query("SELECT * FROM merge_upload($1::text, $2::uuid)", [
            auth.orgId,
            uploadId,
          ]);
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
    logger.error(
      "CSV upload failed",
      error instanceof Error ? error : undefined
    );
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
