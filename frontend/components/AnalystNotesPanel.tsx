import React from "react";
import { useEffect, useState } from "react";
import { Toast } from "./Toast";

type Mode = "essentials" | "pro" | "simplified";

type AnalystNote = {
  id: string;
  content: string;
  createdAt: string;
  mode: Mode;
};

type ContextSummary = {
  metrics?: {
    spend?: number;
    conversions?: number;
    cpa?: number;
    ctr?: number;
    cvr?: number;
    spendDeltaPct?: number;
    conversionDeltaPct?: number;
  };
  forecast?: {
    metric: string;
    horizonDays: number;
    modelUsed: string;
    nextDate: string;
    nextValue: number;
  };
  dataSources?: string[];
  industry?: string;
  goals?: string[];
};

export function AnalystNotesPanel() {
  const [notes, setNotes] = useState<AnalystNote[]>([]);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<Mode>("pro");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [contextSummary, setContextSummary] = useState<ContextSummary | null>(
    null
  );
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);
  const [showContext, setShowContext] = useState(true);
  const [toast, setToast] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const lastNote = notes[0];

  const fetchNotes = async () => {
    const res = await fetch("/api/analyst-notes/prompt");
    if (!res.ok) return;
    const body = await res.json();
    setNotes(body.notes ?? []);
  };

  const fetchContext = async () => {
    try {
      setContextLoading(true);
      setContextError(null);
      const res = await fetch("/api/analyst-notes/context");
      if (!res.ok) {
        setContextError("Failed to load context");
        setContextLoading(false);
        return;
      }
      const body = await res.json();
      setContextSummary(body.summary ?? null);
      if (body.summary?.metrics || body.summary?.forecast) {
        setShowContext(true);
      }
    } catch {
      setContextError("Failed to load context");
    } finally {
      setContextLoading(false);
    }
  };

  useEffect(() => {
    void fetchNotes();
    void fetchContext();
  }, []);

  const submitPrompt = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!prompt.trim()) return;
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/analyst-notes/prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, mode }),
      });
      if (!res.ok) {
        setStatus("error");
        setError("Failed to generate analyst note");
        return;
      }
      await Promise.all([fetchNotes(), fetchContext()]);
      setPrompt("");
      setStatus("idle");
      setToast({ kind: "success", text: "Analyst note generated" });
      setTimeout(() => setToast(null), 2500);
    } catch {
      setStatus("error");
      setError("Failed to generate analyst note");
      setToast({ kind: "error", text: "Failed to generate note" });
      setTimeout(() => setToast(null), 2500);
    }
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-900">Analyst Notes</h3>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] uppercase text-gray-700">
            {mode}
          </span>
          {status === "loading" && (
            <span className="text-xs text-gray-500">Generating...</span>
          )}
        </div>
      </div>

      <form onSubmit={submitPrompt} className="space-y-2">
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          className="w-full rounded border border-gray-300 p-2 text-sm"
          rows={2}
          placeholder="Ask the analyst: e.g., Explain yesterday's conversion dip"
        />
        <div className="flex items-center justify-between">
          <select
            value={mode}
            onChange={e => setMode(e.target.value as Mode)}
            className="rounded border border-gray-300 p-2 text-sm"
          >
            <option value="pro">Pro</option>
            <option value="essentials">Essentials</option>
            <option value="simplified">Simplified</option>
          </select>
          <button
            type="submit"
            disabled={status === "loading" || prompt.trim().length === 0}
            className="rounded bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {status === "loading" ? "Generating..." : "Generate Note"}
          </button>
        </div>
      </form>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {contextError && (
        <p className="mt-1 text-xs text-red-600">{contextError}</p>
      )}
      {toast && (
        <div className="animate-fade-in mt-2">
          <Toast text={toast.text} kind={toast.kind} />
        </div>
      )}
      {lastNote && (
        <details
          className="mt-2 rounded border border-gray-200 bg-gray-50 p-2 text-xs text-gray-700"
          open
        >
          <summary className="flex cursor-pointer justify-between text-[11px] text-gray-600">
            <span className="font-semibold text-gray-800">Latest note</span>
            <span>{new Date(lastNote.createdAt).toLocaleString()}</span>
          </summary>
          <div className="mt-1 whitespace-pre-wrap">{lastNote.content}</div>
        </details>
      )}

      <div className="mt-4 space-y-2">
        {contextSummary && showContext && (
          <div className="space-y-2 rounded border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-800">
                Context snapshot
              </span>
              <div className="flex items-center gap-2">
                {contextLoading && (
                  <span className="text-[11px] text-gray-500">Refreshing…</span>
                )}
                <button
                  type="button"
                  onClick={fetchContext}
                  className="rounded border border-gray-300 px-2 py-0.5 text-[11px] text-gray-700 hover:bg-gray-100"
                  disabled={contextLoading}
                >
                  Refresh
                </button>
              </div>
            </div>
            {contextSummary.metrics && (
              <div className="flex flex-wrap gap-3">
                {contextSummary.metrics.spend !== undefined && (
                  <span>Spend: ${contextSummary.metrics.spend.toFixed(0)}</span>
                )}
                {contextSummary.metrics.conversions !== undefined && (
                  <span>
                    Conversions: {contextSummary.metrics.conversions.toFixed(0)}
                  </span>
                )}
                {contextSummary.metrics.cpa !== undefined && (
                  <span>CPA: ${contextSummary.metrics.cpa.toFixed(2)}</span>
                )}
                {contextSummary.metrics.spendDeltaPct !== undefined && (
                  <span>
                    Spend WoW:{" "}
                    {(contextSummary.metrics.spendDeltaPct * 100).toFixed(1)}%
                  </span>
                )}
                {contextSummary.metrics.conversionDeltaPct !== undefined && (
                  <span>
                    Conv WoW:{" "}
                    {(contextSummary.metrics.conversionDeltaPct * 100).toFixed(
                      1
                    )}
                    %
                  </span>
                )}
              </div>
            )}
            {contextSummary.forecast && (
              <div className="flex flex-wrap gap-2">
                <span>
                  Forecast: {contextSummary.forecast.metric} (
                  {contextSummary.forecast.horizonDays}d,{" "}
                  {contextSummary.forecast.modelUsed})
                </span>
                <span>
                  Next: {contextSummary.forecast.nextDate} →{" "}
                  {contextSummary.forecast.nextValue.toFixed(1)}
                </span>
              </div>
            )}
            {contextSummary.dataSources &&
              contextSummary.dataSources.length > 0 && (
                <div>Sources: {contextSummary.dataSources.join(", ")}</div>
              )}
            {contextSummary.industry && (
              <div>Industry: {contextSummary.industry}</div>
            )}
            {contextSummary.goals && contextSummary.goals.length > 0 && (
              <div>Goals: {contextSummary.goals.join(", ")}</div>
            )}
          </div>
        )}
        {notes.length === 0 && (
          <p className="text-sm text-gray-600">No notes yet.</p>
        )}
        {notes.map(note => (
          <div
            key={note.id}
            className="rounded border border-gray-100 bg-gray-50 p-2 text-sm"
          >
            <div className="flex justify-between text-xs text-gray-600">
              <span>{new Date(note.createdAt).toLocaleString()}</span>
              <span className="rounded bg-gray-200 px-2 py-0.5 text-[10px] uppercase tracking-wide">
                {note.mode}
              </span>
            </div>
            <div className="mt-1 whitespace-pre-wrap text-gray-800">
              {note.content}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between pt-2 text-[11px] text-gray-500">
          <span>
            {contextSummary
              ? showContext
                ? "Context visible"
                : "Context hidden"
              : "Context unavailable"}
          </span>
          <button
            type="button"
            onClick={() => setShowContext(prev => !prev)}
            className="rounded border border-gray-300 px-2 py-0.5 text-[11px] text-gray-700 hover:bg-gray-100"
          >
            {showContext ? "Hide context" : "Show context"}
          </button>
        </div>
      </div>
    </div>
  );
}
