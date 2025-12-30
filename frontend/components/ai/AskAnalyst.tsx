import React, { useState, useCallback, useRef, useEffect } from 'react';

interface Citation {
  source: string;
  metric: string;
  value: string;
  date?: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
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
  mode?: 'simple' | 'advanced';
  contextData?: Record<string, any>;
  maxHistory?: number;
  /** Enable fullscreen modal on mobile */
  mobileFullscreen?: boolean;
  /** Callback when modal is closed (for mobile fullscreen) */
  onClose?: () => void;
}

export const AskAnalyst = ({
  mode = 'advanced',
  contextData,
  maxHistory = 10,
  mobileFullscreen = false,
  onClose
}: AskAnalystProps) => {
  const [prompt, setPrompt] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState<boolean>(true);
  const [followUpSuggestions, setFollowUpSuggestions] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load conversation history from localStorage
  useEffect(() => {
    const savedHistory = localStorage.getItem('askAnalyst_history');
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory);
        setMessages(parsed.map((msg: any) => ({
          ...msg,
          timestamp: new Date(msg.timestamp)
        })));
      } catch (err) {
        console.error('Failed to load conversation history:', err);
      }
    }
  }, []);

  // Save conversation history to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem('askAnalyst_history', JSON.stringify(messages.slice(-maxHistory)));
    }
  }, [messages, maxHistory]);

  const handleSubmit = useCallback(async (event?: React.FormEvent, quickPrompt?: string) => {
    event?.preventDefault();
    const questionText = quickPrompt || prompt.trim();
    
    if (!questionText) {
      setError("Please enter a question.");
      return;
    }

    // Add user message
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: questionText,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setPrompt('');
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/ask-analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          prompt: questionText, 
          mode,
          context: contextData,
          conversationHistory: messages.slice(-5).map(m => ({
            role: m.role,
            content: m.content
          }))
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
        role: 'assistant',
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
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      // Remove the user message if request failed
      setMessages(prev => prev.filter(m => m.id !== userMessage.id));
    } finally {
      setIsLoading(false);
    }
  }, [prompt, mode, contextData, messages]);

  const handleClearHistory = useCallback(() => {
    setMessages([]);
    setFollowUpSuggestions([]);
    localStorage.removeItem('askAnalyst_history');
    setPrompt('');
  }, []);

  const handleQuickQuestion = useCallback((question: string) => {
    setPrompt(question);
    handleSubmit(undefined, question);
  }, [handleSubmit]);

  const placeholder = mode === 'simple' 
    ? "Ask a simple question about your marketing results..." 
    : "e.g., Explain why conversions dipped yesterday and how CPC trended...";

  // Mobile fullscreen container classes
  const containerClasses = mobileFullscreen
    ? 'fixed inset-0 z-50 bg-white flex flex-col md:relative md:inset-auto md:z-auto md:rounded-lg md:shadow md:max-h-[600px]'
    : 'bg-white rounded-lg shadow overflow-hidden flex flex-col h-full max-h-[600px]';

  return (
    <div className={containerClasses}>
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-2xl" role="img" aria-label="AI">🤖</span>
          <div>
            <h2 className="text-lg font-semibold text-white">
              {mode === 'simple' ? "AI Assistant" : "AI Analyst"}
            </h2>
            <p className="text-xs text-blue-100 hidden sm:block">
              Ask anything about your data
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {/* Mobile close button */}
          {mobileFullscreen && onClose && (
            <button
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-blue-500 hover:bg-blue-400 text-white transition-colors md:hidden"
              aria-label="Close chat"
            >
              ✕
            </button>
          )}
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-blue-500 hover:bg-blue-400 text-white transition-colors"
            title={showHistory ? "Hide history" : "Show history"}
            aria-label={showHistory ? "Hide history" : "Show history"}
          >
            {showHistory ? "📖" : "📕"}
          </button>
          {messages.length > 0 && (
            <button
              onClick={handleClearHistory}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-blue-500 hover:bg-blue-400 text-white transition-colors"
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
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg p-3 ${
                  message.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-gray-200 text-gray-900'
                }`}
              >
                {/* Message Content */}
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>

                {/* Recommendations */}
                {message.recommendations && message.recommendations.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <p className="text-xs font-semibold mb-2">💡 Recommendations:</p>
                    <ul className="text-xs space-y-1">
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
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <p className="text-xs font-semibold mb-2">📊 Data Sources:</p>
                    <div className="text-xs space-y-1">
                      {message.citations.map((citation, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-gray-600">
                          <span className="font-medium">{citation.metric}:</span>
                          <span>{citation.value}</span>
                          <span className="text-gray-400">({citation.source})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timestamp */}
                <p className="text-xs opacity-70 mt-2">
                  {message.timestamp.toLocaleTimeString()}
                </p>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-white border border-gray-200 rounded-lg p-3 max-w-[85%]">
                <div className="flex items-center gap-2">
                  <div className="animate-pulse flex gap-1">
                    <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animation-delay-200"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animation-delay-400"></div>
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
        <div className="border-t border-gray-200 p-3 bg-gray-50 shrink-0">
          <p className="text-xs font-semibold text-gray-700 mb-2">💬 Quick follow-ups:</p>
          <div className="flex flex-wrap gap-2">
            {followUpSuggestions.map((suggestion, idx) => (
              <button
                key={idx}
                onClick={() => handleQuickQuestion(suggestion)}
                className="text-xs sm:text-sm px-3 py-2 min-h-[40px] bg-white border border-gray-300 rounded-full hover:bg-blue-50 hover:border-blue-300 active:bg-blue-100 transition-colors touch-manipulation"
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
        <div className="bg-red-50 border-t border-red-200 p-3">
          <p className="text-sm text-red-700">
            <span className="font-semibold">⚠️ Error:</span> {error}
          </p>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="border-t border-gray-200 p-3 sm:p-4 bg-white shrink-0">
        <div className="flex gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            className="flex-1 rounded-lg border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-base sm:text-sm resize-none min-h-[48px]"
            placeholder={placeholder}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !prompt.trim()}
            className="min-h-[48px] min-w-[48px] px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium text-sm touch-manipulation"
            aria-label={isLoading ? "Sending..." : "Send message"}
          >
            {isLoading ? "⏳" : "Send"}
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2 hidden sm:block">
          Press <kbd className="px-1 py-0.5 bg-gray-100 border border-gray-300 rounded">Enter</kbd> to send, <kbd className="px-1 py-0.5 bg-gray-100 border border-gray-300 rounded">Shift+Enter</kbd> for new line
        </p>
      </form>
    </div>
  );
};

