import Link from "next/link";
import { useState } from "react";

interface DemoBannerProps {
  /** URL to redirect after user clicks connect */
  connectUrl?: string;
  /** Whether to show the dismiss button */
  dismissable?: boolean;
  /** Callback when dismissed */
  onDismiss?: () => void;
}

/**
 * Banner shown when viewing demo/sample dashboard data.
 * Encourages users to connect their real data sources.
 */
export function DemoBanner({
  connectUrl = "/connectors",
  dismissable = false,
  onDismiss,
}: DemoBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <div className="border-b border-amber-200 bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100">
            <span className="text-lg" role="img" aria-label="Sample data indicator">
              📊
            </span>
          </div>
          <div>
            <p className="text-sm font-medium text-amber-900">
              You&apos;re viewing sample data
            </p>
            <p className="text-xs text-amber-700">
              Connect your ad accounts to see your real performance insights
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={connectUrl}
            className="rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-amber-700"
          >
            Connect Your Data
          </Link>
          {dismissable && (
            <button
              onClick={handleDismiss}
              className="rounded-md p-1.5 text-amber-600 transition-colors hover:bg-amber-100"
              aria-label="Dismiss demo banner"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
