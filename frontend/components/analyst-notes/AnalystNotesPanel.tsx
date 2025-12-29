import React, { useState, useEffect, useCallback } from "react";
import { formatDistanceToNow } from "date-fns";

interface AnalystNote {
  id: string;
  title?: string | null;
  content: string;
  contentRich?: unknown;
  mode: "essentials" | "pro" | "simplified";
  createdAt: string;
  updatedAt?: string;
  createdBy?: string | null;
  lastEditedBy?: string | null;
  isPinned?: boolean;
  tags?: string[];
}

interface NoteVersion {
  id: string;
  versionNumber: number;
  content?: string | null;
  editedBy?: string | null;
  editSummary?: string | null;
  createdAt: string;
}

interface NoteComment {
  id: string;
  authorId: string;
  authorName?: string | null;
  content: string;
  isResolved: boolean;
  createdAt: string;
  replies?: NoteComment[];
}

interface AnalystNotesPanelProps {
  mode?: "essentials" | "pro" | "simplified";
  reportId?: string;
  onNoteSelect?: (note: AnalystNote) => void;
}

export function AnalystNotesPanel({
  mode,
  reportId,
  onNoteSelect,
}: AnalystNotesPanelProps) {
  const [notes, setNotes] = useState<AnalystNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<AnalystNote | null>(null);
  const [versions, setVersions] = useState<NoteVersion[]>([]);
  const [comments, setComments] = useState<NoteComment[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"content" | "versions" | "comments">("content");

  // Fetch notes
  const fetchNotes = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (mode) params.set("mode", mode);
      if (reportId) params.set("reportId", reportId);
      params.set("limit", "20");

      const res = await fetch(`/api/analyst-notes/latest?${params}`);
      const data = await res.json();
      if (data.ok) {
        setNotes(data.notes);
      }
    } catch (error) {
      console.error("Failed to fetch notes:", error);
    } finally {
      setLoading(false);
    }
  }, [mode, reportId]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  // Fetch versions when note is selected
  const fetchVersions = useCallback(async (noteId: string) => {
    try {
      const res = await fetch(`/api/analyst-notes/${noteId}/versions`);
      const data = await res.json();
      if (data.ok) {
        setVersions(data.versions);
      }
    } catch (error) {
      console.error("Failed to fetch versions:", error);
    }
  }, []);

  // Fetch comments when note is selected
  const fetchComments = useCallback(async (noteId: string) => {
    try {
      const res = await fetch(`/api/analyst-notes/${noteId}/comments`);
      const data = await res.json();
      if (data.ok) {
        setComments(data.comments);
      }
    } catch (error) {
      console.error("Failed to fetch comments:", error);
    }
  }, []);

  const handleNoteSelect = useCallback(
    (note: AnalystNote) => {
      setSelectedNote(note);
      setEditContent(note.content);
      setEditTitle(note.title || "");
      setIsEditing(false);
      fetchVersions(note.id);
      fetchComments(note.id);
      onNoteSelect?.(note);
    },
    [fetchVersions, fetchComments, onNoteSelect]
  );

  const handleSave = async () => {
    if (!selectedNote) return;
    setSaving(true);

    try {
      const res = await fetch(`/api/analyst-notes/${selectedNote.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: editContent,
          title: editTitle,
          editSummary: "Manual edit",
        }),
      });

      const data = await res.json();
      if (data.ok) {
        setSelectedNote(data.note);
        setIsEditing(false);
        fetchNotes();
        fetchVersions(selectedNote.id);
      }
    } catch (error) {
      console.error("Failed to save note:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (note: AnalystNote) => {
    try {
      await fetch(`/api/analyst-notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !note.isPinned }),
      });
      fetchNotes();
    } catch (error) {
      console.error("Failed to toggle pin:", error);
    }
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!selectedNote) return;

    try {
      const res = await fetch(`/api/analyst-notes/${selectedNote.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionNumber }),
      });

      if (res.ok) {
        // Refresh the note
        const noteRes = await fetch(`/api/analyst-notes/${selectedNote.id}`);
        const noteData = await noteRes.json();
        if (noteData.ok) {
          setSelectedNote(noteData.note);
          setEditContent(noteData.note.content);
          fetchVersions(selectedNote.id);
        }
      }
    } catch (error) {
      console.error("Failed to restore version:", error);
    }
  };

  const handleAddComment = async () => {
    if (!selectedNote || !newComment.trim()) return;

    try {
      const res = await fetch(`/api/analyst-notes/${selectedNote.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment }),
      });

      if (res.ok) {
        setNewComment("");
        fetchComments(selectedNote.id);
      }
    } catch (error) {
      console.error("Failed to add comment:", error);
    }
  };

  const handleResolveComment = async (commentId: string) => {
    if (!selectedNote) return;

    try {
      await fetch(`/api/analyst-notes/${selectedNote.id}/comments`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentId, action: "resolve" }),
      });
      fetchComments(selectedNote.id);
    } catch (error) {
      console.error("Failed to resolve comment:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="flex h-full bg-white dark:bg-gray-900 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
      {/* Notes List Sidebar */}
      <div className="w-80 border-r border-gray-200 dark:border-gray-700 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Analyst Notes
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {notes.length} notes
          </p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {notes.map((note) => (
            <button
              key={note.id}
              onClick={() => handleNoteSelect(note)}
              className={`w-full p-4 text-left border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${
                selectedNote?.id === note.id
                  ? "bg-blue-50 dark:bg-blue-900/20 border-l-4 border-l-blue-500"
                  : ""
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {note.isPinned && (
                      <span className="text-yellow-500 text-xs">📌</span>
                    )}
                    <h3 className="font-medium text-gray-900 dark:text-white truncate">
                      {note.title || "Untitled Note"}
                    </h3>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2 mt-1">
                    {note.content.slice(0, 100)}...
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs text-gray-400">
                      {formatDistanceToNow(new Date(note.createdAt), { addSuffix: true })}
                    </span>
                    {note.tags && note.tags.length > 0 && (
                      <span className="text-xs bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded">
                        {note.tags[0]}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          ))}

          {notes.length === 0 && (
            <div className="p-8 text-center text-gray-500 dark:text-gray-400">
              No notes yet
            </div>
          )}
        </div>
      </div>

      {/* Note Detail */}
      {selectedNote ? (
        <div className="flex-1 flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
            <div>
              {isEditing ? (
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Note title"
                  className="text-xl font-semibold bg-transparent border-b border-gray-300 dark:border-gray-600 focus:border-blue-500 outline-none w-full text-gray-900 dark:text-white"
                />
              ) : (
                <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {selectedNote.title || "Untitled Note"}
                </h1>
              )}
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Last edited{" "}
                {formatDistanceToNow(
                  new Date(selectedNote.updatedAt || selectedNote.createdAt),
                  { addSuffix: true }
                )}
                {selectedNote.lastEditedBy && ` by ${selectedNote.lastEditedBy}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleTogglePin(selectedNote)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                title={selectedNote.isPinned ? "Unpin" : "Pin"}
              >
                {selectedNote.isPinned ? "📌" : "📍"}
              </button>

              {isEditing ? (
                <>
                  <button
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="px-4 py-2 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-4 py-2 text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                  Edit
                </button>
              )}
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-gray-200 dark:border-gray-700">
            <div className="flex">
              {(["content", "versions", "comments"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === tab
                      ? "border-blue-500 text-blue-600 dark:text-blue-400"
                      : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                  }`}
                >
                  {tab === "content" && "Content"}
                  {tab === "versions" && `Versions (${versions.length})`}
                  {tab === "comments" && `Comments (${comments.length})`}
                </button>
              ))}
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === "content" && (
              <>
                {isEditing ? (
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full h-full min-h-[400px] p-4 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none font-mono text-sm"
                    placeholder="Write your note content here... Markdown supported."
                  />
                ) : (
                  <div className="prose dark:prose-invert max-w-none">
                    <pre className="whitespace-pre-wrap font-sans text-gray-700 dark:text-gray-300">
                      {selectedNote.content}
                    </pre>
                  </div>
                )}
              </>
            )}

            {activeTab === "versions" && (
              <div className="space-y-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Version history allows you to restore previous versions of this note.
                </p>

                {versions.length === 0 ? (
                  <p className="text-gray-400 dark:text-gray-500 text-center py-8">
                    No version history yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {versions.map((version) => (
                      <div
                        key={version.id}
                        className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-medium text-gray-900 dark:text-white">
                              Version {version.versionNumber}
                            </span>
                            <span className="text-sm text-gray-500 dark:text-gray-400 ml-2">
                              {formatDistanceToNow(new Date(version.createdAt), {
                                addSuffix: true,
                              })}
                            </span>
                          </div>
                          <button
                            onClick={() => handleRestoreVersion(version.versionNumber)}
                            className="text-sm text-blue-500 hover:text-blue-600"
                          >
                            Restore
                          </button>
                        </div>
                        {version.editSummary && (
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {version.editSummary}
                          </p>
                        )}
                        <p className="text-sm text-gray-400 dark:text-gray-500 mt-2 line-clamp-2">
                          {version.content?.slice(0, 150)}...
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "comments" && (
              <div className="space-y-4">
                {/* Add Comment */}
                <div className="flex gap-2">
                  <textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Add a comment... Use @username to mention someone"
                    className="flex-1 p-3 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none text-sm"
                    rows={2}
                  />
                  <button
                    onClick={handleAddComment}
                    disabled={!newComment.trim()}
                    className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 self-end"
                  >
                    Post
                  </button>
                </div>

                {/* Comments List */}
                <div className="space-y-4">
                  {comments.map((comment) => (
                    <div
                      key={comment.id}
                      className={`p-4 border rounded-lg ${
                        comment.isResolved
                          ? "border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20"
                          : "border-gray-200 dark:border-gray-700"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="font-medium text-gray-900 dark:text-white">
                            {comment.authorName || "Anonymous"}
                          </span>
                          <span className="text-sm text-gray-500 dark:text-gray-400 ml-2">
                            {formatDistanceToNow(new Date(comment.createdAt), {
                              addSuffix: true,
                            })}
                          </span>
                        </div>
                        {!comment.isResolved && (
                          <button
                            onClick={() => handleResolveComment(comment.id)}
                            className="text-sm text-green-500 hover:text-green-600"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                      <p className="text-gray-700 dark:text-gray-300 mt-2">
                        {comment.content}
                      </p>
                      {comment.isResolved && (
                        <span className="text-xs text-green-600 dark:text-green-400 mt-2 inline-block">
                          ✓ Resolved
                        </span>
                      )}

                      {/* Nested replies */}
                      {comment.replies && comment.replies.length > 0 && (
                        <div className="mt-4 pl-4 border-l-2 border-gray-200 dark:border-gray-700 space-y-3">
                          {comment.replies.map((reply) => (
                            <div key={reply.id}>
                              <span className="font-medium text-gray-900 dark:text-white text-sm">
                                {reply.authorName || "Anonymous"}
                              </span>
                              <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                                {formatDistanceToNow(new Date(reply.createdAt), {
                                  addSuffix: true,
                                })}
                              </span>
                              <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">
                                {reply.content}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {comments.length === 0 && (
                    <p className="text-gray-400 dark:text-gray-500 text-center py-8">
                      No comments yet. Start a discussion!
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-gray-500 dark:text-gray-400">
          Select a note to view details
        </div>
      )}
    </div>
  );
}
