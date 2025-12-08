import type { ClientReportV2 } from "../lib/report-dto";

const formatNumber = (value?: number | null) =>
  typeof value === "number" && isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : "--";

const deriveMetrics = (report?: ClientReportV2 | null) => {
  const spend = report?.high_level?.find(m => m.label?.toLowerCase() === "spend")?.current ?? null;
  const conversions = report?.high_level?.find(m => m.label?.toLowerCase() === "conversions")?.current ?? null;
  const revenue = report?.high_level?.find(m => m.label?.toLowerCase() === "revenue")?.current ?? null;
  const cpa = spend && conversions ? spend / conversions : null;
  const roi = revenue && spend ? (revenue - spend) / spend : null;
  const spendTrend = report?.high_level?.find(m => m.label?.toLowerCase() === "spend")?.pct_change ?? null;
  const convTrend = report?.high_level?.find(m => m.label?.toLowerCase() === "conversions")?.pct_change ?? null;
  return { spend, conversions, cpa, roi, spendTrend, convTrend };
};

const trendIcon = (pct?: number | null) => {
  if (pct == null) return null;
  if (pct > 0) return { icon: "↑", color: "text-green-600" };
  if (pct < 0) return { icon: "↓", color: "text-red-600" };
  return { icon: "→", color: "text-gray-500" };
};

type Props = {
  report?: ClientReportV2 | null;
  forecastNote?: string | null;
  channelCompare?: Array<{ label: string; value: number }>;
  benchmarkNote?: string | null;
  benchmarkBadge?: { label: string; status: "above" | "below" | "at" } | null;
  loading?: boolean;
};

export function SimplifiedDashboard({
  report,
  forecastNote,
  benchmarkNote,
  benchmarkBadge,
  channelCompare,
  loading,
}: Props) {
  const { spend, conversions, cpa, roi, spendTrend, convTrend } = deriveMetrics(report);

  const cards = [
    { label: "Spend", value: formatNumber(spend), trend: trendIcon(spendTrend) },
    { label: "Conversions", value: formatNumber(conversions), trend: trendIcon(convTrend) },
    { label: "CPA", value: cpa ? `$${cpa.toFixed(2)}` : "--", suffix: "" },
    { label: "ROI", value: roi ? `${(roi * 100).toFixed(1)}%` : "--", suffix: "" },
  ];

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Quick Overview</h2>
          <p className="text-xs text-gray-600">Essential KPIs with plain language</p>
        </div>
        {loading && <span className="text-xs text-gray-500">Loading…</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(card => (
          <div
            key={card.label}
            className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm text-gray-800"
          >
            <p className="flex items-center justify-between text-xs uppercase tracking-wide text-gray-500">
              <span>{card.label}</span>
              {card.trend && <span className={card.trend.color}>{card.trend.icon}</span>}
            </p>
            <p className="text-lg font-semibold text-gray-900">{card.value}</p>
          </div>
        ))}
      </div>

      {benchmarkBadge && (
        <div className="mt-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold">
          <span
            className={
              benchmarkBadge.status === "above"
                ? "text-green-700"
                : benchmarkBadge.status === "below"
                  ? "text-red-700"
                  : "text-gray-700"
            }
          >
            {benchmarkBadge.status === "above"
              ? "Above industry"
              : benchmarkBadge.status === "below"
                ? "Below industry"
                : "At industry"}
          </span>
          <span className="text-gray-600">{benchmarkBadge.label}</span>
        </div>
      )}

      <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-3 text-sm text-gray-800">
        <p className="font-semibold text-gray-900">Trend & Forecast</p>
        <p className="text-gray-700">
          {forecastNote ??
            "We’ll show a short-term forecast once you sync data. Expect a simple next-period outlook with an uncertainty note."}
        </p>
      </div>

      {channelCompare && channelCompare.length > 0 && (
        <div className="mt-4 rounded-lg border border-gray-100 bg-white p-3 text-sm text-gray-800 shadow-sm">
          <p className="font-semibold text-gray-900">Channel comparison</p>
          <div className="mt-2 space-y-2">
            {channelCompare.slice(0, 3).map(item => (
              <div key={item.label} className="flex items-center justify-between">
                <span className="text-gray-700">{item.label}</span>
                <span className="text-gray-900 font-semibold">{formatNumber(item.value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {benchmarkNote && (
        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
          {benchmarkNote}
        </div>
      )}
    </div>
  );
}
