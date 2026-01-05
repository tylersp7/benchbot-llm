import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  fetchAnalystNote,
  updateAnalystNote,
  deleteAnalystNote,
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
        const note = await fetchAnalystNote(auth.orgId, noteId);
        if (!note) {
          return res.status(404).json({ error: "Note not found" });
        }
        return res.status(200).json({ ok: true, note });
      }

      case "PUT":
      case "PATCH": {
        const { content, contentRich, title, tags, isPinned, editSummary } =
          req.body;

        await updateAnalystNote(auth.orgId, noteId, {
          content,
          contentRich,
          title,
          tags,
          isPinned,
          editedBy: auth.userId,
          editSummary,
        });

        const updated = await fetchAnalystNote(auth.orgId, noteId);
        return res.status(200).json({ ok: true, note: updated });
      }

      case "DELETE": {
        await deleteAnalystNote(auth.orgId, noteId);
        return res.status(200).json({ ok: true });
      }

      default:
        res.setHeader("Allow", "GET, PUT, PATCH, DELETE");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error(`[analyst-notes/${noteId}] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
