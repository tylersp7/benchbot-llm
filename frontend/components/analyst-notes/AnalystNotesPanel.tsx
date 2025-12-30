import React, { useState, useEffect, useCallback } from "react";
import { formatDistanceToNow } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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

interface EnhancedAnalysis {
  statisticalInterpretation?: string;
  experimentSuggestions?: string[];
  rootCauseAnalysis?: string;
  generatedAt?: string;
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
  const [activeTab, setActiveTab] = useState<"content" | "insights" | "versions" | "comments">("content");
  const [enhancedAnalysis, setEnhancedAnalysis] = useState<EnhancedAnalysis | null>(null);
  const [generatingInsights, setGeneratingInsights] = useState(false);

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
      setEnhancedAnalysis(null);
      fetchVersions(note.id);
      fetchComments(note.id);
      onNoteSelect?.(note);
    },
    [fetchVersions, fetchComments, onNoteSelect]
  );

  // Generate enhanced insights for the selected note
  const generateEnhancedInsights = async () => {
    if (!selectedNote) return;
    setGeneratingInsights(true);

    try {
      const res = await fetch("/api/analyst-notes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteId: selectedNote.id,
          content: selectedNote.content,
          analysisType: "enhanced",
        }),
      });

      const data = await res.json();
      if (data.ok && data.analysis) {
        setEnhancedAnalysis({
          statisticalInterpretation: data.analysis.statisticalInterpretation,
          experimentSuggestions: data.analysis.experimentSuggestions,
          rootCauseAnalysis: data.analysis.rootCauseAnalysis,
          generatedAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error("Failed to generate insights:", error);
    } finally {
      setGeneratingInsights(false);
    }
  };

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
              {(["content", "insights", "versions", "comments"] as const).map((tab) => (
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
                  {tab === "insights" && "🔬 Insights"}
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
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        Markdown supported (headers, lists, bold, code blocks)
                      </span>
                    </div>
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full h-full min-h-[400px] p-4 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none font-mono text-sm"
                      placeholder="Write your note content here... Markdown supported."
                    />
                  </div>
                ) : (
                  <div className="prose dark:prose-invert max-w-none prose-headings:text-gray-900 dark:prose-headings:text-white prose-p:text-gray-700 dark:prose-p:text-gray-300 prose-li:text-gray-700 dark:prose-li:text-gray-300 prose-code:bg-gray-100 dark:prose-code:bg-gray-800 prose-code:px-1 prose-code:py-0.5 prose-code:rounded">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {selectedNote.content}
                    </ReactMarkdown>
                  </div>
                )}
              </>
            )}

            {activeTab === "insights" && (
              <div className="space-y-6">
                {/* Generate Button */}
                {!enhancedAnalysis && (
                  <div className="text-center py-8">
                    <p className="text-gray-500 dark:text-gray-400 mb-4">
                      Generate AI-powered insights including statistical interpretation,
                      experiment suggestions, and root cause analysis.
                    </p>
                    <button
                      onClick={generateEnhancedInsights}
                      disabled={generatingInsights}
                      className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {generatingInsights ? (
                        <>
                          <span className="animate-spin">⏳</span>
                          Generating...
                        </>
                      ) : (
                        <>
                          🔬 Generate Enhanced Analysis
                        </>
                      )}
                    </button>
                  </div>
                )}

                {enhancedAnalysis && (
                  <div className="space-y-6">
                    {/* Statistical Interpretation */}
                    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                      <h3 className="text-sm font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-2 mb-3">
                        📊 Statistical Interpretation
                      </h3>
                      <div className="prose prose-sm dark:prose-invert max-w-none text-blue-900 dark:text-blue-100">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {enhancedAnalysis.statisticalInterpretation || "No statistical interpretation available."}
                        </ReactMarkdown>
                      </div>
                    </div>

                    {/* Experiment Suggestions */}
                    <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg p-4">
                      <h3 className="text-sm font-semibold text-purple-700 dark:text-purple-300 flex items-center gap-2 mb-3">
                        🧪 Experiment Suggestions
                      </h3>
                      {enhancedAnalysis.experimentSuggestions && enhancedAnalysis.experimentSuggestions.length > 0 ? (
                        <ul className="space-y-2">
                          {enhancedAnalysis.experimentSuggestions.map((suggestion, index) => (
                            <li key={index} className="flex items-start gap-2 text-sm text-purple-900 dark:text-purple-100">
                              <span className="text-purple-500 mt-1">•</span>
                              <span>{suggestion}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-purple-700 dark:text-purple-300">
                          No experiment suggestions available.
                        </p>
                      )}
                    </div>

                    {/* Root Cause Analysis */}
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
                      <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2 mb-3">
                        🔍 Root Cause Analysis
                      </h3>
                      <div className="prose prose-sm dark:prose-invert max-w-none text-amber-900 dark:text-amber-100">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {enhancedAnalysis.rootCauseAnalysis || "No root cause analysis available."}
                        </ReactMarkdown>
                      </div>
                    </div>

                    {/* Regenerate Button */}
                    <div className="text-center pt-4 border-t border-gray-200 dark:border-gray-700">
                      <button
                        onClick={generateEnhancedInsights}
                        disabled={generatingInsights}
                        className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                      >
                        {generatingInsights ? "Regenerating..." : "↻ Regenerate Analysis"}
                      </button>
                      {enhancedAnalysis.generatedAt && (
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                          Generated {formatDistanceToNow(new Date(enhancedAnalysis.generatedAt), { addSuffix: true })}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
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
