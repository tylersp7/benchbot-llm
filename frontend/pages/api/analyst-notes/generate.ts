import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { generateAndPersistAnalystNote } from "@/lib/server/analyst-notes-llm";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const { prompt, mode } = req.body as { prompt?: string; mode?: string };

    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: "Prompt is required" });
    }

    const normalizedMode =
      mode === "essentials" || mode === "simplified" ? mode : "pro";

    const note = await generateAndPersistAnalystNote(
      auth.orgId,
      prompt.trim(),
      normalizedMode
    );

    return res.status(200).json({ ok: true, note });
  } catch (error) {
    console.error("[analyst-notes/generate] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}

