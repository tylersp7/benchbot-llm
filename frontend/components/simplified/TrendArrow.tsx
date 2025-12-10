import React from 'react';

type TrendDirection = 'up' | 'down' | 'neutral';
type Severity = 'positive' | 'negative' | 'neutral';

interface TrendArrowProps {
  direction: TrendDirection;
  percentage?: number;
  label?: string;
  severity?: Severity;
  size?: 'sm' | 'md' | 'lg';
  inline?: boolean;
}

/**
 * TrendArrow Component
 * 
 * Displays a visual trend indicator with up/down arrows and percentage change.
 * Used in Essentials/Simplified mode for quick visual feedback.
 * 
 * Implements spec requirement: "Trend Highlights: Up/down arrows with % change WoW"
 */
export const TrendArrow: React.FC<TrendArrowProps> = ({
  direction,
  percentage,
  label,
  severity,
  size = 'md',
  inline = false,
}) => {
  // Map severity based on direction if not provided
  const determinedSeverity = severity || (
    direction === 'up' ? 'positive' : direction === 'down' ? 'negative' : 'neutral'
  );

  const sizeClasses = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
  };

  const colorClasses = {
    positive: 'text-green-600',
    negative: 'text-red-600',
    neutral: 'text-gray-600',
  };

  const bgColorClasses = {
    positive: 'bg-green-50',
    negative: 'bg-red-50',
    neutral: 'bg-gray-50',
  };

  const borderColorClasses = {
    positive: 'border-green-200',
    negative: 'border-red-200',
    neutral: 'border-gray-200',
  };

  const arrow = {
    up: '↑',
    down: '↓',
    neutral: '→',
  };

  const badgeContent = (
    <span className={`font-semibold ${colorClasses[determinedSeverity]} ${sizeClasses[size]}`}>
      {arrow[direction]}
      {percentage !== undefined && ` ${Math.abs(percentage).toFixed(1)}%`}
    </span>
  );

  if (inline) {
    return (
      <span className="inline-flex items-center gap-1">
        {badgeContent}
        {label && <span className="text-sm text-gray-600">{label}</span>}
      </span>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-2 rounded border ${bgColorClasses[determinedSeverity]} ${borderColorClasses[determinedSeverity]}`}>
      {badgeContent}
      {label && <span className="text-sm text-gray-700">{label}</span>}
    </div>
  );
};
