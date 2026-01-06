/**
 * Logo Upload API
 *
 * Handles organization logo uploads with base64 data URL storage.
 * Validates file type and size, converts to data URL, and stores in org_settings.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { IncomingForm, type File, type Files } from "formidable";
import { promises as fs } from "fs";
import { requireRole } from "@/lib/server/auth";
import { handleOrgContextError } from "@/lib/server/tenancy";
import { withPgClient } from "@/lib/server/db";

export const config = {
  api: {
    bodyParser: false,
  },
};

// Maximum file size: 500KB
const MAX_FILE_SIZE = 500 * 1024;

// Allowed MIME types for logos
const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/svg+xml",
  "image/webp",
];

const parseForm = (req: NextApiRequest) =>
  new Promise<{ fields: Record<string, unknown>; files: Files }>(
    (resolve, reject) => {
      const form = new IncomingForm({
        multiples: false,
        maxFileSize: MAX_FILE_SIZE,
      });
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
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Require ADMIN or OWNER role
  let orgId: string;
  try {
    const ctx = await requireRole(req, ["ADMIN", "OWNER"]);
    orgId = ctx.orgId;
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  try {
    const { files } = await parseForm(req);
    const maybeFile = files.file as File | File[] | undefined;
    const file = Array.isArray(maybeFile) ? maybeFile[0] : maybeFile;

    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    // Validate MIME type
    const mimeType = file.mimetype || "";
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return res.status(400).json({
        error: `Invalid file type. Allowed: PNG, JPEG, GIF, SVG, WebP`,
      });
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return res.status(400).json({
        error: `File too large. Maximum size: ${MAX_FILE_SIZE / 1024}KB`,
      });
    }

    // Read file and convert to base64 data URL
    const fileBuffer = await fs.readFile(file.filepath);
    const base64 = fileBuffer.toString("base64");
    const dataUrl = `data:${mimeType};base64,${base64}`;

    // Store in database
    await withPgClient(async client => {
      await client.query(
        `INSERT INTO org_settings (org_id, logo_url)
         VALUES ($1, $2)
         ON CONFLICT (org_id) DO UPDATE SET logo_url = EXCLUDED.logo_url`,
        [orgId, dataUrl]
      );
    });

    // Clean up temp file
    try {
      await fs.unlink(file.filepath);
    } catch {
      // Ignore cleanup errors
    }

    return res.status(200).json({
      ok: true,
      logo_url: dataUrl,
      message: "Logo uploaded successfully",
    });
  } catch (error) {
    console.error("Logo upload error:", error);

    // Handle file size exceeded error from formidable
    const errCode = (error as { code?: string })?.code;
    const errMessage = error instanceof Error ? error.message : "";
    if (errCode === "LIMIT_FILE_SIZE" || errMessage.includes("maxFileSize")) {
      return res.status(400).json({
        error: `File too large. Maximum size: ${MAX_FILE_SIZE / 1024}KB`,
      });
    }

    return res.status(500).json({
      error: "Failed to upload logo",
    });
  }
}
