import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  fetchNoteComments,
  addNoteComment,
  resolveNoteComment,
  deleteNoteComment,
  createMention,
} from "@/lib/server/analyst-notes";

// Parse @mentions from comment text using matchAll
function extractMentions(content: string): string[] {
  const mentionRegex = /@\[([^\]]+)\]\(([^)]+)\)/g;
  const matches = content.matchAll(mentionRegex);
  const mentions: string[] = [];
  for (const match of matches) {
    mentions.push(match[2]); // Extract user ID from @[name](userId) format
  }
  return mentions;
}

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
        const comments = await fetchNoteComments(auth.orgId, noteId);
        return res.status(200).json({ ok: true, comments });
      }

      case "POST": {
        const { content, parentCommentId, authorName } = req.body;

        if (!content || typeof content !== "string") {
          return res.status(400).json({ error: "Content is required" });
        }

        const commentId = await addNoteComment(auth.orgId, {
          noteId,
          authorId: auth.userId,
          authorName: authorName || "Unknown User",
          content,
          parentCommentId,
        });

        // Create mentions for any @mentioned users
        const mentionedUserIds = extractMentions(content);
        for (const mentionedUserId of mentionedUserIds) {
          await createMention(auth.orgId, {
            noteId,
            commentId,
            mentionedUserId,
            mentionedBy: auth.userId,
          });
        }

        return res.status(201).json({ ok: true, commentId });
      }

      case "PATCH": {
        // Resolve a comment
        const { commentId, action } = req.body;

        if (!commentId) {
          return res.status(400).json({ error: "commentId is required" });
        }

        if (action === "resolve") {
          await resolveNoteComment(auth.orgId, commentId, auth.userId);
          return res
            .status(200)
            .json({ ok: true, message: "Comment resolved" });
        }

        return res.status(400).json({ error: "Invalid action" });
      }

      case "DELETE": {
        const { commentId } = req.body;

        if (!commentId) {
          return res.status(400).json({ error: "commentId is required" });
        }

        await deleteNoteComment(auth.orgId, commentId);
        return res.status(200).json({ ok: true });
      }

      default:
        res.setHeader("Allow", "GET, POST, PATCH, DELETE");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error(`[analyst-notes/${noteId}/comments] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
