/**
 * Collapsible Section
 *
 * Expandable section for grouping related content on mobile.
 * Used for organizing widgets into logical groups.
 */

import React, { useState, useRef, useEffect } from "react";

interface CollapsibleSectionProps {
  /** Section title */
  title: string;
  /** Number of items in section (optional badge) */
  itemCount?: number;
  /** Initial expanded state */
  defaultExpanded?: boolean;
  /** Section content */
  children: React.ReactNode;
  /** Additional class for the section */
  className?: string;
}

/**
 * Plus/Minus icon for expand/collapse
 */
const ExpandIcon: React.FC<{ expanded: boolean }> = ({ expanded }) => (
  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100">
    <svg
      className="h-4 w-4 text-gray-600"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      {expanded ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
      )}
    </svg>
  </div>
);

/**
 * Collapsible Section Component
 */
export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  itemCount,
  defaultExpanded = true,
  children,
  className = "",
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState<number | "auto">("auto");

  // Measure content height for smooth animation
  useEffect(() => {
    if (contentRef.current) {
      const height = contentRef.current.scrollHeight;
      setContentHeight(height);
    }
  }, [children]);

  return (
    <section className={`${className}`}>
      {/* Section header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex min-h-touch w-full items-center justify-between rounded-lg px-1 py-3 text-left transition-colors active:bg-gray-50"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            {title}
          </h2>
          {typeof itemCount === "number" && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gray-100 px-1.5 text-xs font-medium text-gray-600">
              {itemCount}
            </span>
          )}
        </div>
        <ExpandIcon expanded={isExpanded} />
      </button>

      {/* Section content with animation */}
      <div
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{
          maxHeight: isExpanded ? contentHeight : 0,
          opacity: isExpanded ? 1 : 0,
        }}
      >
        <div ref={contentRef} className="space-y-3 pb-4">
          {children}
        </div>
      </div>
    </section>
  );
};

/**
 * Simple section divider for mobile layouts
 */
export const SectionDivider: React.FC<{ className?: string }> = ({
  className = "",
}) => <div className={`-mx-4 h-2 bg-gray-100 ${className}`} />;

export default CollapsibleSection;
