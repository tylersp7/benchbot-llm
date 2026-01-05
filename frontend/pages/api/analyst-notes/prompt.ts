import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  saveAnalystNote,
  fetchLatestAnalystNotes,
} from "@/lib/server/analyst-notes";
import {
  assembleAnalystContext,
  generateAnalystResponse,
} from "@/lib/server/analyst-notes-llm";

const promptSchema = z.object({
  prompt: z.string().min(4),
  mode: z.enum(["essentials", "pro", "simplified"]).optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method === "GET") {
    return handleList(req, res);
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const parsed = promptSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const mode = parsed.data.mode ?? "pro";
    const context = await assembleAnalystContext(auth.orgId);
    const content = await generateAnalystResponse(
      parsed.data.prompt,
      context,
      mode
    );
    const noteId = await saveAnalystNote(auth.orgId, {
      content,
      mode,
      aiModelVersion: process.env.OPENAI_API_KEY ? "gpt-4o-mini" : "fallback",
    });

    return res.status(200).json({
      ok: true,
      noteId,
      content,
    });
  } catch (error) {
    console.error("[analyst-notes/prompt] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}

async function handleList(req: NextApiRequest, res: NextApiResponse) {
  try {
    const auth = await requireAuthOrg(req);
    const notes = await fetchLatestAnalystNotes(auth.orgId, { limit: 5 });
    return res.status(200).json({ ok: true, notes });
  } catch (error) {
    console.error("[analyst-notes/list] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
