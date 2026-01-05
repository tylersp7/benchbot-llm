/**
 * UpgradeCTA Component
 *
 * Reusable upgrade call-to-action component for tier-gated features.
 * Can be displayed inline, as a banner, or as a modal overlay.
 */

import React from "react";
import { track } from "@/lib/analytics";

// Inline SVG icons to avoid external dependencies
const LockIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
    />
  </svg>
);

const SparklesIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"
    />
  </svg>
);

const ArrowRightIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
    />
  </svg>
);

export type SubscriptionTier = "free" | "essentials" | "pro" | "enterprise";

export interface UpgradeCTAProps {
  /** Feature that requires upgrade */
  feature: string;
  /** Title for the CTA */
  title: string;
  /** Description explaining what they get */
  description: string;
  /** Target tier to upgrade to */
  targetTier: SubscriptionTier;
  /** Display variant */
  variant?: "inline" | "banner" | "card" | "overlay";
  /** Optional custom CTA button text */
  buttonText?: string;
  /** Optional callback when upgrade is clicked */
  onUpgradeClick?: () => void;
  /** Show lock icon */
  showLockIcon?: boolean;
  /** Custom class name */
  className?: string;
}

const TIER_DISPLAY_NAMES: Record<SubscriptionTier, string> = {
  free: "Free",
  essentials: "Essentials",
  pro: "Pro",
  enterprise: "Enterprise",
};

const TIER_COLORS: Record<
  SubscriptionTier,
  { bg: string; border: string; text: string }
> = {
  free: { bg: "bg-gray-50", border: "border-gray-200", text: "text-gray-700" },
  essentials: {
    bg: "bg-blue-50",
    border: "border-blue-200",
    text: "text-blue-700",
  },
  pro: {
    bg: "bg-indigo-50",
    border: "border-indigo-200",
    text: "text-indigo-700",
  },
  enterprise: {
    bg: "bg-purple-50",
    border: "border-purple-200",
    text: "text-purple-700",
  },
};

export function UpgradeCTA({
  feature,
  title,
  description,
  targetTier,
  variant = "card",
  buttonText,
  onUpgradeClick,
  showLockIcon = true,
  className = "",
}: UpgradeCTAProps): JSX.Element {
  const colors = TIER_COLORS[targetTier];
  const tierName = TIER_DISPLAY_NAMES[targetTier];

  const handleClick = () => {
    track("recommendation_upgrade_clicked", {
      feature,
      targetTier,
      variant,
    });
    onUpgradeClick?.();
    // Navigate to billing page if no custom handler
    if (!onUpgradeClick) {
      window.location.href = "/settings/billing";
    }
  };

  const content = (
    <>
      <div className="flex items-start gap-3">
        {showLockIcon && (
          <div className={`flex-shrink-0 rounded-full p-2 ${colors.bg}`}>
            <LockIcon className={`h-5 w-5 ${colors.text}`} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
          <p className="mt-1 text-sm text-gray-600">{description}</p>
        </div>
      </div>
      <button
        onClick={handleClick}
        className={`mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${colors.bg} ${colors.text} border ${colors.border} transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2`}
      >
        <SparklesIcon className="h-4 w-4" />
        {buttonText || `Upgrade to ${tierName}`}
        <ArrowRightIcon className="h-4 w-4" />
      </button>
    </>
  );

  if (variant === "inline") {
    return (
      <span
        className={`inline-flex items-center gap-1 text-sm ${colors.text} cursor-pointer hover:underline ${className}`}
        onClick={handleClick}
      >
        <LockIcon className="h-3.5 w-3.5" />
        <span>{buttonText || `Upgrade to ${tierName}`}</span>
      </span>
    );
  }

  if (variant === "banner") {
    return (
      <div
        className={`w-full ${colors.bg} border-l-4 ${colors.border} p-4 ${className}`}
        role="alert"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {showLockIcon && <LockIcon className={`h-5 w-5 ${colors.text}`} />}
            <div>
              <p className="font-medium text-gray-900">{title}</p>
              <p className="text-sm text-gray-600">{description}</p>
            </div>
          </div>
          <button
            onClick={handleClick}
            className={`inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium ${colors.text} border ${colors.border} transition-opacity hover:opacity-90`}
          >
            <SparklesIcon className="h-4 w-4" />
            {buttonText || `Upgrade to ${tierName}`}
          </button>
        </div>
      </div>
    );
  }

  if (variant === "overlay") {
    return (
      <div
        className={`absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-t from-white via-white/95 to-white/70 backdrop-blur-[2px] ${className}`}
      >
        <div className="max-w-sm px-6 py-4 text-center">
          {showLockIcon && (
            <div
              className={`mx-auto h-12 w-12 rounded-full ${colors.bg} mb-4 flex items-center justify-center`}
            >
              <LockIcon className={`h-6 w-6 ${colors.text}`} />
            </div>
          )}
          <h4 className="text-lg font-semibold text-gray-900">{title}</h4>
          <p className="mt-2 text-sm text-gray-600">{description}</p>
          <button
            onClick={handleClick}
            className={`mt-4 inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium ${colors.bg} ${colors.text} border ${colors.border} shadow-sm transition-opacity hover:opacity-90`}
          >
            <SparklesIcon className="h-4 w-4" />
            {buttonText || `Upgrade to ${tierName}`}
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // Default: card variant
  return (
    <div
      className={`rounded-lg border p-4 ${colors.border} ${colors.bg} ${className}`}
      role="region"
      aria-label="Upgrade prompt"
    >
      {content}
    </div>
  );
}

/**
 * LockedFeatureOverlay - Wrapper that adds an upgrade overlay to children
 */
export interface LockedFeatureOverlayProps {
  /** Whether the feature is locked */
  locked: boolean;
  /** Feature name for tracking */
  feature: string;
  /** Title for the upgrade CTA */
  title: string;
  /** Description for the upgrade CTA */
  description: string;
  /** Target tier */
  targetTier: SubscriptionTier;
  /** Children to render (will be blurred/covered when locked) */
  children: React.ReactNode;
  /** Optional callback when upgrade is clicked */
  onUpgradeClick?: () => void;
  /** Custom class name */
  className?: string;
}

export function LockedFeatureOverlay({
  locked,
  feature,
  title,
  description,
  targetTier,
  children,
  onUpgradeClick,
  className = "",
}: LockedFeatureOverlayProps): JSX.Element {
  if (!locked) {
    return <>{children}</>;
  }

  return (
    <div className={`relative ${className}`}>
      <div
        className="pointer-events-none select-none opacity-50 blur-sm"
        aria-hidden="true"
      >
        {children}
      </div>
      <UpgradeCTA
        feature={feature}
        title={title}
        description={description}
        targetTier={targetTier}
        variant="overlay"
        onUpgradeClick={onUpgradeClick}
      />
    </div>
  );
}

export default UpgradeCTA;
