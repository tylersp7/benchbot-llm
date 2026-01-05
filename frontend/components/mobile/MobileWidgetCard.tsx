/**
 * Mobile Widget Card
 *
 * Touch-friendly wrapper for dashboard widgets.
 * Features:
 * - Minimum touch targets (44px)
 * - Proper padding and spacing
 * - Optional loading state
 * - Optional expandable/collapsible behavior
 */

import React, { useState } from "react";

interface MobileWidgetCardProps {
  /** Widget title */
  title: string;
  /** Optional subtitle or description */
  subtitle?: string;
  /** Optional icon to display before title */
  icon?: React.ReactNode;
  /** Whether the card is in loading state */
  isLoading?: boolean;
  /** Whether the card content is collapsible */
  collapsible?: boolean;
  /** Initial collapsed state (only if collapsible) */
  defaultCollapsed?: boolean;
  /** Optional action button in header */
  headerAction?: React.ReactNode;
  /** Card content */
  children: React.ReactNode;
  /** Additional class for the card */
  className?: string;
  /** Optional click handler for the entire card */
  onClick?: () => void;
}

/**
 * Chevron icon for collapsible cards
 */
const ChevronIcon: React.FC<{ expanded: boolean }> = ({ expanded }) => (
  <svg
    className={`h-5 w-5 text-gray-400 transition-transform duration-200 ${
      expanded ? "rotate-180" : ""
    }`}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
);

/**
 * Loading skeleton for widget content
 */
const LoadingSkeleton: React.FC = () => (
  <div className="animate-pulse space-y-3">
    <div className="h-4 w-3/4 rounded bg-gray-200" />
    <div className="h-4 w-1/2 rounded bg-gray-200" />
    <div className="h-20 rounded bg-gray-200" />
  </div>
);

/**
 * Mobile Widget Card Component
 */
export const MobileWidgetCard: React.FC<MobileWidgetCardProps> = ({
  title,
  subtitle,
  icon,
  isLoading = false,
  collapsible = false,
  defaultCollapsed = false,
  headerAction,
  children,
  className = "",
  onClick,
}) => {
  const [isExpanded, setIsExpanded] = useState(!defaultCollapsed);

  const handleHeaderClick = () => {
    if (collapsible) {
      setIsExpanded(!isExpanded);
    } else if (onClick) {
      onClick();
    }
  };

  const isInteractive = collapsible || onClick;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm ${className} `}
    >
      {/* Header */}
      <div
        className={`flex items-center gap-3 p-4 ${isInteractive ? "cursor-pointer active:bg-gray-50" : ""} ${collapsible && !isExpanded ? "" : "border-b border-gray-100"} `}
        onClick={isInteractive ? handleHeaderClick : undefined}
        role={isInteractive ? "button" : undefined}
        aria-expanded={collapsible ? isExpanded : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        onKeyDown={
          isInteractive
            ? e => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleHeaderClick();
                }
              }
            : undefined
        }
      >
        {/* Icon */}
        {icon && <div className="flex-shrink-0 text-gray-500">{icon}</div>}

        {/* Title and subtitle */}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-gray-900">
            {title}
          </h3>
          {subtitle && (
            <p className="truncate text-sm text-gray-500">{subtitle}</p>
          )}
        </div>

        {/* Header action or collapse indicator */}
        {headerAction && !collapsible && (
          <div className="flex-shrink-0">{headerAction}</div>
        )}
        {collapsible && (
          <div className="-mr-2 flex min-h-touch min-w-touch flex-shrink-0 items-center justify-center">
            <ChevronIcon expanded={isExpanded} />
          </div>
        )}
      </div>

      {/* Content */}
      {(!collapsible || isExpanded) && (
        <div className="p-4">{isLoading ? <LoadingSkeleton /> : children}</div>
      )}
    </div>
  );
};

export default MobileWidgetCard;
