/**
 * SalesFAQ Component (Spec #4: Messaging & Sales Readiness)
 *
 * REASONING:
 * Renders sales objection handling Q&A for web UI and PDF.
 * Uses centralized copy tokens from lib/copy.ts for consistent messaging.
 * Optional tag filtering for contextual FAQ display.
 *
 * DESIGN DECISIONS:
 * - Accordion-style expandable questions for compact presentation
 * - Tag-based filtering for contextual FAQ display
 * - Accessible with proper ARIA labels and keyboard navigation
 * - Professional design matching report aesthetic
 */

import React, { useState } from "react";
import type { SalesFAQ as SalesFAQType } from "../lib/report-dto";

interface SalesFAQProps {
  faqs: SalesFAQType[];
  filterTag?: "forecast" | "tracking" | "confidence" | "data" | "method";
  title?: string;
}

export default function SalesFAQ({
  faqs,
  filterTag,
  title = "Frequently Asked Questions",
}: SalesFAQProps) {
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(
    new Set()
  );

  // Filter FAQs by tag if provided
  const filteredFaqs = filterTag
    ? faqs.filter(faq => faq.tag === filterTag)
    : faqs;

  // Don't render if no FAQs after filtering
  if (filteredFaqs.length === 0) {
    return null;
  }

  const toggleFaq = (index: number) => {
    setExpandedIndices(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  const getTagColor = (tag?: string): string => {
    switch (tag) {
      case "forecast":
        return "bg-indigo-100 text-indigo-800";
      case "tracking":
        return "bg-green-100 text-green-800";
      case "confidence":
        return "bg-blue-100 text-blue-800";
      case "data":
        return "bg-purple-100 text-purple-800";
      case "method":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-600";
    }
  };

  return (
    <div className="mb-8 mt-8">
      <h2 className="mb-4 text-2xl font-bold text-gray-900">{title}</h2>
      <div className="space-y-3">
        {filteredFaqs.map((faq, index) => {
          const isExpanded = expandedIndices.has(index);
          return (
            <div
              key={index}
              className="overflow-hidden rounded-lg border border-gray-200 bg-white transition-shadow hover:shadow-md"
            >
              <button
                onClick={() => toggleFaq(index)}
                className="flex w-full items-start justify-between p-4 text-left focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-expanded={isExpanded}
                aria-controls={`faq-answer-${index}`}
              >
                <div className="flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <span
                      id={`faq-question-${index}`}
                      className="font-semibold text-gray-900"
                    >
                      {faq.q}
                    </span>
                    {faq.tag && (
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${getTagColor(faq.tag)}`}
                      >
                        {faq.tag}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`ml-4 transform text-gray-500 transition-transform ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                >
                  ▼
                </span>
              </button>
              {isExpanded && (
                <div
                  id={`faq-answer-${index}`}
                  className="px-4 pb-4 leading-relaxed text-gray-700"
                  role="region"
                  aria-labelledby={`faq-question-${index}`}
                >
                  <p>{faq.a}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * SalesFAQStatic Component - For PDF rendering without interactivity
 *
 * REASONING:
 * Static version for PDF generation that shows all Q&A expanded.
 * Uses same styling as interactive version for consistency.
 */
interface SalesFAQStaticProps {
  faqs: SalesFAQType[];
  filterTag?: "forecast" | "tracking" | "confidence" | "data" | "method";
  title?: string;
}

export function SalesFAQStatic({
  faqs,
  filterTag,
  title = "Frequently Asked Questions",
}: SalesFAQStaticProps) {
  const filteredFaqs = filterTag
    ? faqs.filter(faq => faq.tag === filterTag)
    : faqs;

  if (filteredFaqs.length === 0) {
    return null;
  }

  const getTagColor = (tag?: string): string => {
    switch (tag) {
      case "forecast":
        return "bg-indigo-100 text-indigo-800";
      case "tracking":
        return "bg-green-100 text-green-800";
      case "confidence":
        return "bg-blue-100 text-blue-800";
      case "data":
        return "bg-purple-100 text-purple-800";
      case "method":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-600";
    }
  };

  return (
    <div className="mb-8 mt-8">
      <h2 className="mb-4 text-2xl font-bold text-gray-900">{title}</h2>
      <div className="space-y-4">
        {filteredFaqs.map((faq, index) => (
          <div
            key={index}
            className="rounded border-l-4 border-indigo-500 bg-gray-50 p-4"
          >
            <div className="mb-2 flex items-center gap-2">
              <h3 className="font-semibold text-gray-900">{faq.q}</h3>
              {faq.tag && (
                <span
                  className={`rounded-full px-2 py-1 text-xs ${getTagColor(faq.tag)}`}
                >
                  {faq.tag}
                </span>
              )}
            </div>
            <p className="text-sm leading-relaxed text-gray-700">{faq.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
