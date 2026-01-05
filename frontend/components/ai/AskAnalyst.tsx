import React, { useState, useCallback, useRef, useEffect } from "react";

interface Citation {
  source: string;
  metric: string;
  value: string;
  date?: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  recommendations?: string[];
  citations?: Citation[];
  timestamp: Date;
}

interface AskAnalystResponseData {
  explanation: string;
  recommendations: string[];
  citations?: Citation[];
  followUpSuggestions?: string[];
}

interface AskAnalystProps {
  mode?: "simple" | "advanced";
  contextData?: Record<string, any>;
  maxHistory?: number;
  /** Enable fullscreen modal on mobile */
  mobileFullscreen?: boolean;
  /** Callback when modal is closed (for mobile fullscreen) */
  onClose?: () => void;
}

export const AskAnalyst = ({
  mode = "advanced",
  contextData,
  maxHistory = 10,
  mobileFullscreen = false,
  onClose,
}: AskAnalystProps) => {
  const [prompt, setPrompt] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState<boolean>(true);
  const [followUpSuggestions, setFollowUpSuggestions] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Load conversation history from localStorage
  useEffect(() => {
    const savedHistory = localStorage.getItem("askAnalyst_history");
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory);
        setMessages(
          parsed.map((msg: any) => ({
            ...msg,
            timestamp: new Date(msg.timestamp),
          }))
        );
      } catch (err) {
        console.error("Failed to load conversation history:", err);
      }
    }
  }, []);

  // Save conversation history to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem(
        "askAnalyst_history",
        JSON.stringify(messages.slice(-maxHistory))
      );
    }
  }, [messages, maxHistory]);

  const handleSubmit = useCallback(
    async (event?: React.FormEvent, quickPrompt?: string) => {
      event?.preventDefault();
      const questionText = quickPrompt || prompt.trim();

      if (!questionText) {
        setError("Please enter a question.");
        return;
      }

      // Add user message
      const userMessage: Message = {
        id: `user-${Date.now()}`,
        role: "user",
        content: questionText,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, userMessage]);
      setPrompt("");
      setIsLoading(true);
      setError(null);

      try {
        const res = await fetch("/api/ai/ask-analyst", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: questionText,
            mode,
            context: contextData,
            conversationHistory: messages.slice(-5).map(m => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });

        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error || "Failed to get analyst response");
        }

        const data: AskAnalystResponseData = body.data;

        // Add assistant message
        const assistantMessage: Message = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.explanation,
          recommendations: data.recommendations,
          citations: data.citations,
          timestamp: new Date(),
        };

        setMessages(prev => [...prev, assistantMessage]);
        setFollowUpSuggestions(data.followUpSuggestions || []);

        // Focus back on textarea
        textareaRef.current?.focus();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred"
        );
        // Remove the user message if request failed
        setMessages(prev => prev.filter(m => m.id !== userMessage.id));
      } finally {
        setIsLoading(false);
      }
    },
    [prompt, mode, contextData, messages]
  );

  const handleClearHistory = useCallback(() => {
    setMessages([]);
    setFollowUpSuggestions([]);
    localStorage.removeItem("askAnalyst_history");
    setPrompt("");
  }, []);

  const handleQuickQuestion = useCallback(
    (question: string) => {
      setPrompt(question);
      handleSubmit(undefined, question);
    },
    [handleSubmit]
  );

  const placeholder =
    mode === "simple"
      ? "Ask a simple question about your marketing results..."
      : "e.g., Explain why conversions dipped yesterday and how CPC trended...";

  // Mobile fullscreen container classes
  const containerClasses = mobileFullscreen
    ? "fixed inset-0 z-50 bg-white flex flex-col md:relative md:inset-auto md:z-auto md:rounded-lg md:shadow md:max-h-[600px]"
    : "bg-white rounded-lg shadow overflow-hidden flex flex-col h-full max-h-[600px]";

  return (
    <div className={containerClasses}>
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between bg-gradient-to-r from-blue-600 to-blue-700 p-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl" role="img" aria-label="AI">
            🤖
          </span>
          <div>
            <h2 className="text-lg font-semibold text-white">
              {mode === "simple" ? "AI Assistant" : "AI Analyst"}
            </h2>
            <p className="hidden text-xs text-blue-100 sm:block">
              Ask anything about your data
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {/* Mobile close button */}
          {mobileFullscreen && onClose && (
            <button
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-blue-500 text-white transition-colors hover:bg-blue-400 md:hidden"
              aria-label="Close chat"
            >
              ✕
            </button>
          )}
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-blue-500 text-white transition-colors hover:bg-blue-400"
            title={showHistory ? "Hide history" : "Show history"}
            aria-label={showHistory ? "Hide history" : "Show history"}
          >
            {showHistory ? "📖" : "📕"}
          </button>
          {messages.length > 0 && (
            <button
              onClick={handleClearHistory}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-blue-500 text-white transition-colors hover:bg-blue-400"
              title="Clear conversation"
              aria-label="Clear conversation"
            >
              🗑️
            </button>
          )}
        </div>
      </div>

      {/* Conversation History */}
      {showHistory && messages.length > 0 && (
        <div className="flex-1 space-y-4 overflow-y-auto bg-gray-50 p-4">
          {messages.map(message => (
            <div
              key={message.id}
              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-lg p-3 ${
                  message.role === "user"
                    ? "bg-blue-600 text-white"
                    : "border border-gray-200 bg-white text-gray-900"
                }`}
              >
                {/* Message Content */}
                <p className="whitespace-pre-wrap text-sm">{message.content}</p>

                {/* Recommendations */}
                {message.recommendations &&
                  message.recommendations.length > 0 && (
                    <div className="mt-3 border-t border-gray-200 pt-3">
                      <p className="mb-2 text-xs font-semibold">
                        💡 Recommendations:
                      </p>
                      <ul className="space-y-1 text-xs">
                        {message.recommendations.map((rec, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-green-600">✓</span>
                            <span>{rec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {/* Citations */}
                {message.citations && message.citations.length > 0 && (
                  <div className="mt-3 border-t border-gray-200 pt-3">
                    <p className="mb-2 text-xs font-semibold">
                      📊 Data Sources:
                    </p>
                    <div className="space-y-1 text-xs">
                      {message.citations.map((citation, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 text-gray-600"
                        >
                          <span className="font-medium">
                            {citation.metric}:
                          </span>
                          <span>{citation.value}</span>
                          <span className="text-gray-400">
                            ({citation.source})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timestamp */}
                <p className="mt-2 text-xs opacity-70">
                  {message.timestamp.toLocaleTimeString()}
                </p>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-lg border border-gray-200 bg-white p-3">
                <div className="flex items-center gap-2">
                  <div className="flex animate-pulse gap-1">
                    <div className="h-2 w-2 rounded-full bg-gray-400"></div>
                    <div className="animation-delay-200 h-2 w-2 rounded-full bg-gray-400"></div>
                    <div className="animation-delay-400 h-2 w-2 rounded-full bg-gray-400"></div>
                  </div>
                  <span className="text-sm text-gray-600">Analyzing...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Follow-up Suggestions */}
      {followUpSuggestions.length > 0 && showHistory && (
        <div className="shrink-0 border-t border-gray-200 bg-gray-50 p-3">
          <p className="mb-2 text-xs font-semibold text-gray-700">
            💬 Quick follow-ups:
          </p>
          <div className="flex flex-wrap gap-2">
            {followUpSuggestions.map((suggestion, idx) => (
              <button
                key={idx}
                onClick={() => handleQuickQuestion(suggestion)}
                className="min-h-[40px] touch-manipulation rounded-full border border-gray-300 bg-white px-3 py-2 text-xs transition-colors hover:border-blue-300 hover:bg-blue-50 active:bg-blue-100 sm:text-sm"
                disabled={isLoading}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="border-t border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">
            <span className="font-semibold">⚠️ Error:</span> {error}
          </p>
        </div>
      )}

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-gray-200 bg-white p-3 sm:p-4"
      >
        <div className="flex gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            className="min-h-[48px] flex-1 resize-none rounded-lg border-gray-300 text-base shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            placeholder={placeholder}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !prompt.trim()}
            className="min-h-[48px] min-w-[48px] touch-manipulation rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 active:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={isLoading ? "Sending..." : "Send message"}
          >
            {isLoading ? "⏳" : "Send"}
          </button>
        </div>
        <p className="mt-2 hidden text-xs text-gray-500 sm:block">
          Press{" "}
          <kbd className="rounded border border-gray-300 bg-gray-100 px-1 py-0.5">
            Enter
          </kbd>{" "}
          to send,{" "}
          <kbd className="rounded border border-gray-300 bg-gray-100 px-1 py-0.5">
            Shift+Enter
          </kbd>{" "}
          for new line
        </p>
      </form>
    </div>
  );
};
