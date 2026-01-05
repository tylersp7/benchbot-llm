import { randomUUID } from "crypto";
import { withPgClient } from "@/lib/server/db";

// Types for rich text content (Tiptap/ProseMirror compatible)
export interface RichTextContent {
  type: string;
  content?: RichTextContent[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  attrs?: Record<string, unknown>;
}

export type AnalystNote = {
  id: string;
  orgId: string;
  reportId?: string | null;
  aiModelVersion?: string | null;
  content: string;
  contentRich?: RichTextContent | null;
  mode: "essentials" | "pro" | "simplified";
  createdAt: string;
  updatedAt?: string;
  createdBy?: string | null;
  lastEditedBy?: string | null;
  isPinned?: boolean;
  tags?: string[];
  title?: string | null;
};

export type NoteVersion = {
  id: string;
  noteId: string;
  versionNumber: number;
  content?: string | null;
  contentRich?: RichTextContent | null;
  editedBy?: string | null;
  editSummary?: string | null;
  createdAt: string;
};

export type NoteComment = {
  id: string;
  noteId: string;
  parentCommentId?: string | null;
  authorId: string;
  authorName?: string | null;
  content: string;
  isResolved: boolean;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  replies?: NoteComment[];
};

export type NoteMention = {
  id: string;
  noteId?: string | null;
  commentId?: string | null;
  mentionedUserId: string;
  mentionedBy: string;
  isRead: boolean;
  createdAt: string;
};

// ============ CRUD Operations ============

export async function saveAnalystNote(
  orgId: string,
  params: {
    content: string;
    contentRich?: RichTextContent;
    mode: "essentials" | "pro" | "simplified";
    reportId?: string | null;
    aiModelVersion?: string | null;
    createdBy?: string;
    title?: string;
    tags?: string[];
  }
): Promise<string> {
  const id = randomUUID();
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO analyst_notes (id, org_id, report_id, content, content_rich, mode, ai_model_version, created_by, title, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        orgId,
        params.reportId ?? null,
        params.content,
        params.contentRich ? JSON.stringify(params.contentRich) : null,
        params.mode,
        params.aiModelVersion ?? null,
        params.createdBy ?? null,
        params.title ?? null,
        params.tags ?? [],
      ]
    );
  });
  return id;
}

export async function updateAnalystNote(
  orgId: string,
  noteId: string,
  params: {
    content?: string;
    contentRich?: RichTextContent;
    title?: string;
    tags?: string[];
    isPinned?: boolean;
    editedBy?: string;
    editSummary?: string;
    createVersion?: boolean;
  }
): Promise<void> {
  await withPgClient(async client => {
    // If versioning is requested, save current version first
    if (params.createVersion !== false) {
      const current = await client.query(
        `SELECT content, content_rich,
                (SELECT COALESCE(MAX(version_number), 0) FROM analyst_note_versions WHERE note_id = $1) as max_version
         FROM analyst_notes WHERE id = $1 AND org_id = $2`,
        [noteId, orgId]
      );

      if (current.rows.length > 0) {
        const nextVersion = (current.rows[0].max_version || 0) + 1;
        await client.query(
          `INSERT INTO analyst_note_versions (note_id, org_id, version_number, content, content_rich, edited_by, edit_summary)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            noteId,
            orgId,
            nextVersion,
            current.rows[0].content,
            current.rows[0].content_rich,
            params.editedBy ?? null,
            params.editSummary ?? null,
          ]
        );
      }
    }

    // Build dynamic update query
    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (params.content !== undefined) {
      updates.push(`content = $${paramIndex++}`);
      values.push(params.content);
    }
    if (params.contentRich !== undefined) {
      updates.push(`content_rich = $${paramIndex++}`);
      values.push(JSON.stringify(params.contentRich));
    }
    if (params.title !== undefined) {
      updates.push(`title = $${paramIndex++}`);
      values.push(params.title);
    }
    if (params.tags !== undefined) {
      updates.push(`tags = $${paramIndex++}`);
      values.push(params.tags);
    }
    if (params.isPinned !== undefined) {
      updates.push(`is_pinned = $${paramIndex++}`);
      values.push(params.isPinned);
    }
    if (params.editedBy !== undefined) {
      updates.push(`last_edited_by = $${paramIndex++}`);
      values.push(params.editedBy);
    }

    if (updates.length > 0) {
      updates.push(`updated_at = NOW()`);
      values.push(noteId, orgId);

      await client.query(
        `UPDATE analyst_notes SET ${updates.join(", ")} WHERE id = $${paramIndex++} AND org_id = $${paramIndex}`,
        values
      );
    }
  });
}

export async function deleteAnalystNote(
  orgId: string,
  noteId: string
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `DELETE FROM analyst_notes WHERE id = $1 AND org_id = $2`,
      [noteId, orgId]
    );
  });
}

export async function fetchAnalystNote(
  orgId: string,
  noteId: string
): Promise<AnalystNote | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT id, org_id, report_id, content, content_rich, mode, created_at, updated_at,
              ai_model_version, created_by, last_edited_by, is_pinned, tags, title
       FROM analyst_notes
       WHERE id = $1 AND org_id = $2`,
      [noteId, orgId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      orgId: row.org_id,
      reportId: row.report_id,
      content: row.content,
      contentRich: row.content_rich,
      mode: row.mode,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at?.toISOString(),
      aiModelVersion: row.ai_model_version,
      createdBy: row.created_by,
      lastEditedBy: row.last_edited_by,
      isPinned: row.is_pinned ?? false,
      tags: row.tags ?? [],
      title: row.title,
    };
  });
}

export async function fetchLatestAnalystNotes(
  orgId: string,
  options: {
    limit?: number;
    reportId?: string;
    mode?: "essentials" | "pro" | "simplified";
    tags?: string[];
    pinnedOnly?: boolean;
  } = {}
): Promise<AnalystNote[]> {
  const { limit = 10, reportId, mode, tags, pinnedOnly } = options;

  return withPgClient(async client => {
    const conditions: string[] = ["org_id = $1"];
    const values: unknown[] = [orgId];
    let paramIndex = 2;

    if (reportId) {
      conditions.push(`report_id = $${paramIndex++}`);
      values.push(reportId);
    }
    if (mode) {
      conditions.push(`mode = $${paramIndex++}`);
      values.push(mode);
    }
    if (tags && tags.length > 0) {
      conditions.push(`tags && $${paramIndex++}`);
      values.push(tags);
    }
    if (pinnedOnly) {
      conditions.push(`is_pinned = true`);
    }

    values.push(limit);

    const result = await client.query(
      `SELECT id, org_id, report_id, content, content_rich, mode, created_at, updated_at,
              ai_model_version, created_by, last_edited_by, is_pinned, tags, title
       FROM analyst_notes
       WHERE ${conditions.join(" AND ")}
       ORDER BY is_pinned DESC NULLS LAST, created_at DESC
       LIMIT $${paramIndex}`,
      values
    );

    return result.rows.map(row => ({
      id: row.id,
      orgId: row.org_id,
      reportId: row.report_id,
      content: row.content,
      contentRich: row.content_rich,
      mode: row.mode,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at?.toISOString(),
      aiModelVersion: row.ai_model_version,
      createdBy: row.created_by,
      lastEditedBy: row.last_edited_by,
      isPinned: row.is_pinned ?? false,
      tags: row.tags ?? [],
      title: row.title,
    }));
  });
}

// ============ Versioning ============

export async function fetchNoteVersions(
  orgId: string,
  noteId: string
): Promise<NoteVersion[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT id, note_id, version_number, content, content_rich, edited_by, edit_summary, created_at
       FROM analyst_note_versions
       WHERE note_id = $1 AND org_id = $2
       ORDER BY version_number DESC`,
      [noteId, orgId]
    );

    return result.rows.map(row => ({
      id: row.id,
      noteId: row.note_id,
      versionNumber: row.version_number,
      content: row.content,
      contentRich: row.content_rich,
      editedBy: row.edited_by,
      editSummary: row.edit_summary,
      createdAt: row.created_at.toISOString(),
    }));
  });
}

export async function restoreNoteVersion(
  orgId: string,
  noteId: string,
  versionNumber: number,
  restoredBy: string
): Promise<void> {
  await withPgClient(async client => {
    // Get the version to restore
    const version = await client.query(
      `SELECT content, content_rich FROM analyst_note_versions
       WHERE note_id = $1 AND org_id = $2 AND version_number = $3`,
      [noteId, orgId, versionNumber]
    );

    if (version.rows.length === 0) {
      throw new Error("Version not found");
    }

    // Update the note with the version content (this will auto-create a new version)
    await updateAnalystNote(orgId, noteId, {
      content: version.rows[0].content,
      contentRich: version.rows[0].content_rich,
      editedBy: restoredBy,
      editSummary: `Restored from version ${versionNumber}`,
    });
  });
}

// ============ Comments ============

export async function addNoteComment(
  orgId: string,
  params: {
    noteId: string;
    authorId: string;
    authorName?: string;
    content: string;
    parentCommentId?: string;
  }
): Promise<string> {
  const id = randomUUID();
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO analyst_note_comments (id, note_id, org_id, author_id, author_name, content, parent_comment_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        params.noteId,
        orgId,
        params.authorId,
        params.authorName ?? null,
        params.content,
        params.parentCommentId ?? null,
      ]
    );
  });
  return id;
}

export async function fetchNoteComments(
  orgId: string,
  noteId: string
): Promise<NoteComment[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT id, note_id, parent_comment_id, author_id, author_name, content,
              is_resolved, resolved_by, resolved_at, created_at, updated_at
       FROM analyst_note_comments
       WHERE note_id = $1 AND org_id = $2
       ORDER BY created_at ASC`,
      [noteId, orgId]
    );

    const comments = result.rows.map(row => ({
      id: row.id,
      noteId: row.note_id,
      parentCommentId: row.parent_comment_id,
      authorId: row.author_id,
      authorName: row.author_name,
      content: row.content,
      isResolved: row.is_resolved ?? false,
      resolvedBy: row.resolved_by,
      resolvedAt: row.resolved_at?.toISOString(),
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      replies: [] as NoteComment[],
    }));

    // Build nested structure
    const commentMap = new Map<string, NoteComment>();
    const rootComments: NoteComment[] = [];

    comments.forEach(comment => {
      commentMap.set(comment.id, comment);
    });

    comments.forEach(comment => {
      if (comment.parentCommentId) {
        const parent = commentMap.get(comment.parentCommentId);
        if (parent) {
          parent.replies = parent.replies || [];
          parent.replies.push(comment);
        }
      } else {
        rootComments.push(comment);
      }
    });

    return rootComments;
  });
}

export async function resolveNoteComment(
  orgId: string,
  commentId: string,
  resolvedBy: string
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `UPDATE analyst_note_comments
       SET is_resolved = true, resolved_by = $3, resolved_at = NOW()
       WHERE id = $1 AND org_id = $2`,
      [commentId, orgId, resolvedBy]
    );
  });
}

export async function deleteNoteComment(
  orgId: string,
  commentId: string
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `DELETE FROM analyst_note_comments WHERE id = $1 AND org_id = $2`,
      [commentId, orgId]
    );
  });
}

// ============ Mentions ============

export async function createMention(
  orgId: string,
  params: {
    noteId?: string;
    commentId?: string;
    mentionedUserId: string;
    mentionedBy: string;
  }
): Promise<string> {
  const id = randomUUID();
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO analyst_note_mentions (id, note_id, comment_id, org_id, mentioned_user_id, mentioned_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        params.noteId ?? null,
        params.commentId ?? null,
        orgId,
        params.mentionedUserId,
        params.mentionedBy,
      ]
    );
  });
  return id;
}

export async function fetchUnreadMentions(
  orgId: string,
  userId: string
): Promise<NoteMention[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT id, note_id, comment_id, mentioned_user_id, mentioned_by, is_read, created_at
       FROM analyst_note_mentions
       WHERE org_id = $1 AND mentioned_user_id = $2 AND is_read = false
       ORDER BY created_at DESC`,
      [orgId, userId]
    );

    return result.rows.map(row => ({
      id: row.id,
      noteId: row.note_id,
      commentId: row.comment_id,
      mentionedUserId: row.mentioned_user_id,
      mentionedBy: row.mentioned_by,
      isRead: row.is_read,
      createdAt: row.created_at.toISOString(),
    }));
  });
}

export async function markMentionsAsRead(
  orgId: string,
  userId: string,
  mentionIds?: string[]
): Promise<void> {
  await withPgClient(async client => {
    if (mentionIds && mentionIds.length > 0) {
      await client.query(
        `UPDATE analyst_note_mentions SET is_read = true
         WHERE org_id = $1 AND mentioned_user_id = $2 AND id = ANY($3)`,
        [orgId, userId, mentionIds]
      );
    } else {
      await client.query(
        `UPDATE analyst_note_mentions SET is_read = true
         WHERE org_id = $1 AND mentioned_user_id = $2`,
        [orgId, userId]
      );
    }
  });
}

// ============ Search ============

export async function searchAnalystNotes(
  orgId: string,
  query: string,
  options: { limit?: number; mode?: string } = {}
): Promise<AnalystNote[]> {
  const { limit = 20, mode } = options;

  return withPgClient(async client => {
    const conditions: string[] = [
      "org_id = $1",
      "(content ILIKE $2 OR title ILIKE $2)",
    ];
    const values: unknown[] = [orgId, `%${query}%`];
    let paramIndex = 3;

    if (mode) {
      conditions.push(`mode = $${paramIndex++}`);
      values.push(mode);
    }

    values.push(limit);

    const result = await client.query(
      `SELECT id, org_id, report_id, content, content_rich, mode, created_at, updated_at,
              ai_model_version, created_by, last_edited_by, is_pinned, tags, title
       FROM analyst_notes
       WHERE ${conditions.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT $${paramIndex}`,
      values
    );

    return result.rows.map(row => ({
      id: row.id,
      orgId: row.org_id,
      reportId: row.report_id,
      content: row.content,
      contentRich: row.content_rich,
      mode: row.mode,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at?.toISOString(),
      aiModelVersion: row.ai_model_version,
      createdBy: row.created_by,
      lastEditedBy: row.last_edited_by,
      isPinned: row.is_pinned ?? false,
      tags: row.tags ?? [],
      title: row.title,
    }));
  });
}
