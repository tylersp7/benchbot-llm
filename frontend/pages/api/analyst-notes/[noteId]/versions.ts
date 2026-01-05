import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  fetchNoteVersions,
  restoreNoteVersion,
} from "@/lib/server/analyst-notes";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const noteId = Array.isArray(req.query.noteId)
    ? req.query.noteId[0]
    : req.query.noteId;

  if (!noteId) {
    return res.status(400).json({ error: "Note ID is required" });
  }

  try {
    const auth = await requireAuthOrg(req);

    switch (req.method) {
      case "GET": {
        const versions = await fetchNoteVersions(auth.orgId, noteId);
        return res.status(200).json({ ok: true, versions });
      }

      case "POST": {
        // Restore a version
        const { versionNumber } = req.body;

        if (typeof versionNumber !== "number") {
          return res.status(400).json({ error: "versionNumber is required" });
        }

        await restoreNoteVersion(
          auth.orgId,
          noteId,
          versionNumber,
          auth.userId
        );
        return res
          .status(200)
          .json({ ok: true, message: `Restored to version ${versionNumber}` });
      }

      default:
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error(`[analyst-notes/${noteId}/versions] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
