import React from "react";

interface SpendChangeReason {
  reason: string;
  likelihood: string;
  details?: string;
}

interface SpendChangeAnalysisProps {
  reasons: SpendChangeReason[];
}

export default function SpendChangeAnalysis({
  reasons,
}: SpendChangeAnalysisProps) {
  if (!reasons || reasons.length === 0) return null;

  const getLikelihoodIcon = (likelihood: string): string => {
    switch (likelihood) {
      case "confirmed":
        return "✅";
      case "likely":
        return "🔵";
      case "possible":
        return "⚪";
      default:
        return "❓";
    }
  };

  const getLikelihoodColor = (likelihood: string): string => {
    switch (likelihood) {
      case "confirmed":
        return "text-green-700 bg-green-50";
      case "likely":
        return "text-blue-700 bg-blue-50";
      case "possible":
        return "text-gray-700 bg-gray-50";
      default:
        return "text-gray-600 bg-gray-50";
    }
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6">
      <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-gray-900">
        <span>💡</span>
        Why Spend Changed
      </h3>

      <div className="space-y-3">
        {reasons.map((reason, index) => (
          <div key={index} className="flex items-start gap-3">
            <span
              className="flex-shrink-0 text-xl"
              aria-label={reason.likelihood}
            >
              {getLikelihoodIcon(reason.likelihood)}
            </span>

            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-gray-900">
                  {reason.reason}
                </span>
                <span
                  className={`rounded-full px-2 py-1 text-xs font-medium ${getLikelihoodColor(reason.likelihood)}`}
                >
                  {reason.likelihood}
                </span>
              </div>

              {reason.details && (
                <p className="mt-1 text-sm italic text-gray-600">
                  {reason.details}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
        <h4 className="mb-2 text-sm font-semibold text-gray-700">
          Quick Actions:
        </h4>
        <ul className="space-y-1 text-sm text-gray-600">
          <li>
            • Check Google Ads and Facebook Ads Manager for paused campaigns
          </li>
          <li>• Verify billing status and payment methods</li>
          <li>• Review ad disapprovals and policy violations</li>
          <li>• Check budget utilization and pacing settings</li>
        </ul>
      </div>
    </div>
  );
}
