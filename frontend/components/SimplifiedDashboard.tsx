import type { ClientReportV2 } from "../lib/report-dto";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip as ChartTooltip,
  Legend,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, ChartTooltip, Legend);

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
  if (pct === null || pct === undefined) return null;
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
  baselineDeltas?: Array<{ metric: string; value: number; baseline: number }>;
  normalizedCoverage?: { channels: string[]; metrics: string[] };
  loading?: boolean;
};

export function SimplifiedDashboard({
  report,
  forecastNote,
  benchmarkNote,
  benchmarkBadge,
  baselineDeltas,
  channelCompare,
  normalizedCoverage,
  loading,
}: Props) {
  const { spend, conversions, cpa, roi, spendTrend, convTrend } = deriveMetrics(report);
  const hasEcom = normalizedCoverage?.channels?.some(c => c.includes("shopify") || c.includes("woocommerce"));
  const hasAds = normalizedCoverage?.channels?.some(c => c.includes("ads"));
  const hasAnalytics = normalizedCoverage?.channels?.some(c => c.includes("ga4") || c.includes("gsc"));
  const hasEmail = normalizedCoverage?.channels?.some(c => c.includes("mailchimp") || c.includes("email"));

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
          {normalizedCoverage && (
            <p className="mt-1 text-[11px] text-gray-600">
              Normalized coverage:{" "}
              {normalizedCoverage.channels.length > 0
                ? `${normalizedCoverage.channels.slice(0, 4).join(", ")}${normalizedCoverage.channels.length > 4 ? " +" : ""}`
                : "Awaiting first sync"}
            </p>
          )}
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

      {baselineDeltas && baselineDeltas.length > 0 && (
        <div className="mt-2 rounded-lg border border-emerald-100 bg-emerald-50 p-2 text-xs text-emerald-900 space-y-1">
          {baselineDeltas.slice(0, 3).map(item => (
            <div key={item.metric}>
              {item.metric} vs industry: {item.value.toFixed(2)} vs {item.baseline.toFixed(2)} (
              {item.value >= item.baseline ? "above" : "below"} baseline)
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-3 text-sm text-gray-800">
        <p className="font-semibold text-gray-900">Trend & Forecast</p>
        <p className="text-gray-700">
          {forecastNote ??
            "We’ll show a short-term forecast once you sync data. Expect a simple next-period outlook with an uncertainty note."}
        </p>
      </div>

      {channelCompare && channelCompare.length > 0 && hasAds && hasAnalytics ? (
        <div className="mt-4 rounded-lg border border-gray-100 bg-white p-3 text-sm text-gray-800 shadow-sm">
          <p className="font-semibold text-gray-900">Channel comparison</p>
          <div className="mt-2">
            <Bar
              data={{
                labels: channelCompare.slice(0, 5).map(c => c.label),
                datasets: [
                  {
                    label: "Value",
                    data: channelCompare.slice(0, 5).map(c => c.value),
                    backgroundColor: "rgba(59, 130, 246, 0.6)",
                  },
                ],
              }}
              options={{
                responsive: true,
                plugins: { legend: { display: false } },
                scales: { y: { ticks: { display: false } } },
              }}
              height={120}
            />
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-dashed border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
          Connect both ads and analytics/SEO sources to see channel comparisons and cross-channel trends.
        </div>
      )}

      {hasEcom && (
        <div className="mt-3 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-900">
          Ecommerce signals detected; add products/orders to enrich funnel widgets.
        </div>
      )}

      {hasAnalytics && !hasAds && (
        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
          Web/SEO data present. Connect ads to unlock spend/ROAS insights.
        </div>
      )}

      {hasAds && !hasAnalytics && (
        <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-xs text-indigo-900">
          Ads connected. Add GA4/GSC to map paid vs organic traffic.
        </div>
      )}

      {hasEmail && (
        <div className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-xs text-emerald-900">
          Email engagement detected; include lifecycle/retention widgets in the next sync.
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
