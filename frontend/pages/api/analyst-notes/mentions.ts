import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  fetchUnreadMentions,
  markMentionsAsRead,
} from "@/lib/server/analyst-notes";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    switch (req.method) {
      case "GET": {
        const mentions = await fetchUnreadMentions(auth.orgId, auth.userId);
        return res.status(200).json({ ok: true, mentions });
      }

      case "POST": {
        // Mark mentions as read
        const { mentionIds } = req.body;

        await markMentionsAsRead(
          auth.orgId,
          auth.userId,
          Array.isArray(mentionIds) ? mentionIds : undefined
        );

        return res
          .status(200)
          .json({ ok: true, message: "Mentions marked as read" });
      }

      default:
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error("[analyst-notes/mentions] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
