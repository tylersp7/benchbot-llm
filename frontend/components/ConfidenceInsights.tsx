import React from "react";

interface ConfidenceInsightsProps {
  summary?: {
    average_score?: number;
    reasons?: string[];
  };
  baseConfidence?: number | null;
  adjustedConfidence?: number | null;
}

const ConfidenceInsights: React.FC<ConfidenceInsightsProps> = ({
  summary,
  baseConfidence,
  adjustedConfidence,
}) => {
  const isBaseConfidenceMissing =
    baseConfidence === null || baseConfidence === undefined;
  const isAdjustedConfidenceMissing =
    adjustedConfidence === null || adjustedConfidence === undefined;

  if (!summary && isBaseConfidenceMissing && isAdjustedConfidenceMissing) {
    return null;
  }

  const reasons = summary?.reasons?.filter(Boolean) ?? [];

  return (
    <div className="rounded-lg border border-purple-200 bg-purple-50 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-purple-900">
          Confidence Overview
        </h3>
        <div className="text-xs text-purple-700">
          Base: {baseConfidence ?? summary?.average_score ?? "—"}% · Adjusted:{" "}
          {adjustedConfidence ?? summary?.average_score ?? "—"}%
        </div>
      </div>
      {reasons.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-purple-800">
          {reasons.map((reason, index) => (
            <li key={`confidence-reason-${index}`}>• {reason}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-purple-700">
          Confidence score reflects current sample size and recent forecast
          accuracy.
        </p>
      )}
    </div>
  );
};

export default ConfidenceInsights;
