/**
 * Collapsible Section
 *
 * Expandable section for grouping related content on mobile.
 * Used for organizing widgets into logical groups.
 */

import React, { useState, useRef, useEffect } from 'react';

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
  <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center">
    <svg
      className="w-4 h-4 text-gray-600"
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
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState<number | 'auto'>('auto');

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
        className="
          w-full flex items-center justify-between
          py-3 px-1
          min-h-touch
          text-left
          active:bg-gray-50 rounded-lg
          transition-colors
        "
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
            {title}
          </h2>
          {typeof itemCount === 'number' && (
            <span className="
              inline-flex items-center justify-center
              min-w-[20px] h-5 px-1.5
              text-xs font-medium
              text-gray-600 bg-gray-100 rounded-full
            ">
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
  className = '',
}) => (
  <div className={`h-2 bg-gray-100 -mx-4 ${className}`} />
);

export default CollapsibleSection;
