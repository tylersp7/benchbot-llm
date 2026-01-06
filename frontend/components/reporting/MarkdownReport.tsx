import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const ReactMarkdown = dynamic(() => import("react-markdown"), {
  loading: () => <div className="h-48 animate-pulse rounded bg-gray-100" />,
});

type RemarkGfmPlugin = typeof import("remark-gfm").default;

interface MarkdownReportProps {
  summary: string | null;
}

export default function MarkdownReport({ summary }: MarkdownReportProps) {
  const [remarkGfm, setRemarkGfm] = useState<RemarkGfmPlugin | null>(null);

  useEffect(() => {
    if (!summary || remarkGfm) {
      return;
    }
    let active = true;
    import("remark-gfm")
      .then(module => {
        if (active) {
          setRemarkGfm(() => module.default ?? module);
        }
      })
      .catch(() => {
        // Ignore markdown enhancer load failures; fall back to basic rendering.
      });
    return () => {
      active = false;
    };
  }, [summary, remarkGfm]);

  if (!summary) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-800">📈 Full Report</h2>
      </div>
      <div className="prose prose-sm max-w-none">
        <ReactMarkdown
          remarkPlugins={remarkGfm ? [remarkGfm] : []}
          components={{
            p: ({ children }) => {
              const text = Array.isArray(children)
                ? children.join("")
                : String(children);

              if (
                text.includes(
                  "Interactive charts are displayed above this section"
                )
              ) {
                return (
                  <div className="not-prose rounded-lg border border-blue-200 bg-blue-50 p-4">
                    <p className="font-medium text-blue-800">
                      📊 Interactive charts are displayed in the section above
                    </p>
                  </div>
                );
              }
              return <p>{children}</p>;
            },
            li: ({ children }) => <li className="text-gray-700">{children}</li>,
            strong: ({ children }) => (
              <strong className="text-gray-900">{children}</strong>
            ),
          }}
        >
          {summary}
        </ReactMarkdown>
      </div>
    </div>
  );
}
