import React, { useState, useCallback } from 'react';

interface AskAnalystResponseData {
  explanation: string;
  recommendations: string[];
}

interface AskAnalystProps {
  mode?: 'simple' | 'advanced';
}

export const AskAnalyst = ({ mode = 'advanced' }: AskAnalystProps) => {
  const [prompt, setPrompt] = useState<string>('');
  const [response, setResponse] = useState<AskAnalystResponseData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(async (event: React.FormEvent) => {
    event.preventDefault();
    if (!prompt.trim()) {
      setError("Please enter a question.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setResponse(null);

    try {
      const res = await fetch('/api/ai/ask-analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mode }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to get analyst response");
      }

      setResponse(body.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [prompt, mode]);

  const placeholder = mode === 'simple' 
    ? "Ask a simple question about your marketing results..." 
    : "e.g., Explain why conversions dipped yesterday and how CPC trended...";

  return (
    <div className="bg-white p-6 rounded-lg shadow space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">
        {mode === 'simple' ? "Ask Your AI Assistant" : "Ask the AI Analyst"}
      </h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="analyst-prompt" className="sr-only">Your Question</label>
          <textarea
            id="analyst-prompt"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            placeholder={placeholder}
            disabled={isLoading}
          />
        </div>
        <button
          type="submit"
          disabled={isLoading || !prompt.trim()}
          className="inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
        >
          {isLoading ? "Analyzing..." : "Ask"}
        </button>
      </form>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
          <strong className="font-bold">Error: </strong>
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      {response && (
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-800">Answer:</h3>
            <p className="text-gray-700">{response.explanation}</p>
          </div>
          {response.recommendations.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-gray-800">Recommendations:</h3>
              <ul className="list-disc list-inside text-gray-700">
                {response.recommendations.map((rec, index) => (
                  <li key={index}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
