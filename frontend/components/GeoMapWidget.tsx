import React, { useEffect, useMemo, useState, useCallback } from "react";
import dynamic from "next/dynamic";

type Mode = "essentials" | "pro" | "simplified";

type GeoLevel = "national" | "state" | "county" | "zip";

type DrillPath = {
  level: GeoLevel;
  code: string;
  name?: string;
};

type GeoMetric = {
  geoType: string;
  geoCode: string;
  geoName?: string;
  metric: string;
  value: number;
  date: string;
  lat?: number;
  lng?: number;
};

type PublicOverlay = {
  geo: string;
  category: string;
  value: number;
  date: string;
  lat?: number;
  lng?: number;
};

type Props = {
  mode: Mode;
  geoType?: string;
  category?: string;
  resolution?: "state" | "county" | "zip";
  geoPrefix?: string;
  defaultMetric?: string;
};

// Map drill level to resolution for API
const LEVEL_TO_RESOLUTION: Record<
  GeoLevel,
  "state" | "county" | "zip" | undefined
> = {
  national: "state",
  state: "county",
  county: "zip",
  zip: undefined, // Can't drill deeper than ZIP
};

// Get next drill level
const getNextLevel = (current: GeoLevel): GeoLevel | null => {
  const order: GeoLevel[] = ["national", "state", "county", "zip"];
  const idx = order.indexOf(current);
  return idx < order.length - 1 ? (order[idx + 1] ?? null) : null;
};

const LeafletMap = dynamic(() => import("./GeoMapWidgetMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded border border-gray-200 bg-gray-50 text-sm text-gray-500">
      Loading map...
    </div>
  ),
});

export function GeoMapWidget({
  mode,
  geoType,
  category,
  resolution: initialResolution,
  geoPrefix: initialGeoPrefix,
  defaultMetric = "spend",
}: Props) {
  const [metrics, setMetrics] = useState<GeoMetric[]>([]);
  const [overlays, setOverlays] = useState<PublicOverlay[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(true);
  const [fitKey, setFitKey] = useState(0);
  const [metric, setMetric] = useState(defaultMetric);

  // Drill-down navigation state
  const [drillPath, setDrillPath] = useState<DrillPath[]>([]);

  // Derive current level and prefix from drill path
  const lastDrillItem = drillPath[drillPath.length - 1];
  const currentLevel: GeoLevel = lastDrillItem?.level ?? "national";
  const currentGeoPrefix = lastDrillItem?.code ?? initialGeoPrefix;

  const currentResolution =
    initialResolution ?? LEVEL_TO_RESOLUTION[currentLevel];

  // Can we drill deeper?
  const canDrill = mode === "pro" && getNextLevel(currentLevel) !== null;

  // Handle drill down into a region
  const handleDrillDown = useCallback(
    (geoCode: string, geoName?: string) => {
      if (!canDrill) return;

      const nextLevel = getNextLevel(currentLevel);
      if (!nextLevel) return;

      const newItem: DrillPath = { level: nextLevel, code: geoCode };
      if (geoName) newItem.name = geoName;
      setDrillPath(prev => [...prev, newItem]);
      setFitKey(k => k + 1); // Trigger map fit to new bounds
    },
    [canDrill, currentLevel]
  );

  // Handle go back one level
  const handleGoBack = useCallback(() => {
    setDrillPath(prev => prev.slice(0, -1));
    setFitKey(k => k + 1);
  }, []);

  // Handle reset to national view
  const handleResetView = useCallback(() => {
    setDrillPath([]);
    setFitKey(k => k + 1);
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (geoType) params.append("geoType", geoType);
        if (category) params.append("category", category);
        if (currentResolution) params.append("resolution", currentResolution);
        if (currentGeoPrefix) params.append("geoPrefix", currentGeoPrefix);
        if (metric) params.append("metric", metric);
        const res = await fetch(`/api/geo/metrics?${params.toString()}`);
        if (!res.ok) {
          setError("Failed to load geo metrics");
          setLoading(false);
          return;
        }
        const data = await res.json();
        setMetrics(data.geoMetrics ?? []);
        setOverlays(data.overlays ?? []);
      } catch {
        setError("Failed to load geo metrics");
      } finally {
        setLoading(false);
      }
    };
    void fetchData();
  }, [geoType, category, currentResolution, currentGeoPrefix, metric]);

  // Build breadcrumb from drill path
  const breadcrumb = useMemo(() => {
    const items: { label: string; onClick?: () => void }[] = [];

    // National item - only clickable if we've drilled down
    if (drillPath.length > 0) {
      items.push({ label: "🇺🇸 National", onClick: handleResetView });
    } else {
      items.push({ label: "🇺🇸 National" });
    }

    drillPath.forEach((step, idx) => {
      const isLast = idx === drillPath.length - 1;
      if (isLast) {
        items.push({ label: step.name || step.code });
      } else {
        items.push({
          label: step.name || step.code,
          onClick: () => setDrillPath(prev => prev.slice(0, idx + 1)),
        });
      }
    });
    return items;
  }, [drillPath, handleResetView]);

  const drilldownHint = useMemo(() => {
    if (mode !== "pro") return "Essentials shows a single region view";
    const nextLevel = getNextLevel(currentLevel);
    return nextLevel
      ? `Click a region to drill down to ${nextLevel} level`
      : "Viewing ZIP code level (most detailed)";
  }, [mode, currentLevel]);

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      {/* Header with title and controls */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">
            Geo Performance
          </h3>
          <p className="text-xs text-gray-600">{drilldownHint}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-600">
            Metric
            <select
              className="ml-2 rounded-full border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 shadow-sm hover:border-gray-300 focus:border-blue-500 focus:outline-none"
              value={metric}
              onChange={e => setMetric(e.target.value)}
            >
              <option value="spend">Spend</option>
              <option value="conversions">Conversions</option>
              <option value="clicks">Clicks</option>
            </select>
          </label>
          {loading && <span className="text-xs text-gray-500">Loading...</span>}
        </div>
      </div>

      {/* Breadcrumb Navigation (Pro mode only) */}
      {mode === "pro" && drillPath.length > 0 && (
        <div className="mb-3 flex items-center gap-1 text-xs">
          <button
            onClick={handleGoBack}
            className="flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2 py-1 text-gray-700 transition-colors hover:bg-gray-100"
          >
            ← Back
          </button>
          <nav className="ml-2 flex items-center gap-1">
            {breadcrumb.map((item, idx) => (
              <span key={idx} className="flex items-center gap-1">
                {idx > 0 && <span className="text-gray-400">›</span>}
                {item.onClick ? (
                  <button
                    onClick={item.onClick}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {item.label}
                  </button>
                ) : (
                  <span className="font-medium text-gray-900">
                    {item.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && metrics.length === 0 && (
        <div className="rounded border border-dashed border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
          No geo metrics available yet
          {currentGeoPrefix ? ` for ${currentGeoPrefix}` : ""}. Try another
          metric or resolution, or upload more data.
        </div>
      )}

      {metrics.length > 0 && (
        <div className="space-y-2">
          <LeafletMap
            metrics={metrics}
            overlays={overlays}
            mode={mode}
            resolution={currentResolution}
            fitKey={fitKey}
            onDrillDown={handleDrillDown}
            canDrill={canDrill}
          />
          <div className="flex items-center justify-between text-xs text-gray-600">
            <button
              type="button"
              onClick={() => setLegendOpen(prev => !prev)}
              className="flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 transition-colors hover:bg-gray-100"
            >
              <span>🗺️</span>
              <span>{legendOpen ? "Hide legend" : "Show legend"}</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFitKey(prev => prev + 1)}
                className="flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 hover:bg-gray-100"
              >
                <span>🔍</span>
                <span>Fit to data</span>
              </button>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-gray-600">
                {currentResolution ?? geoType ?? "state"}
              </span>
            </div>
          </div>
          {legendOpen && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
              {/* Performance metric legend */}
              <div className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1.5 shadow-sm">
                <span className="inline-block h-3 w-3 rounded-full bg-blue-500"></span>
                <span className="font-semibold text-gray-800">{metric}</span>
              </div>

              {/* Category-specific overlay legends */}
              {overlays.length > 0 && (
                <>
                  {/* Get unique categories from overlays */}
                  {Array.from(new Set(overlays.map(o => o.category)))
                    .slice(0, 4)
                    .map(cat => {
                      const colors: Record<
                        string,
                        { bg: string; emoji: string }
                      > = {
                        income: { bg: "bg-blue-400", emoji: "💰" },
                        density: { bg: "bg-purple-400", emoji: "👥" },
                        growth: { bg: "bg-green-400", emoji: "📈" },
                        industry: { bg: "bg-cyan-400", emoji: "🏭" },
                        unemployment: { bg: "bg-red-400", emoji: "📉" },
                        retail: { bg: "bg-orange-400", emoji: "🛒" },
                        housing: { bg: "bg-pink-400", emoji: "🏠" },
                      };
                      const key =
                        cat?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
                      const style = colors[key] ?? {
                        bg: "bg-orange-400",
                        emoji: "📊",
                      };
                      return (
                        <div
                          key={cat}
                          className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1.5 shadow-sm"
                        >
                          <span
                            className={`inline-block h-3 w-3 rounded-full ${style.bg}`}
                          ></span>
                          <span className="font-medium text-gray-700">
                            {style.emoji} {cat}
                          </span>
                        </div>
                      );
                    })}
                </>
              )}

              {overlays.length === 0 && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-700">
                  No baseline data
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {overlays.length > 0 && (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <h4 className="text-sm font-semibold text-gray-900">
            Public Baselines ({category})
          </h4>
          <div className="mt-2 space-y-1 text-xs text-gray-700">
            {overlays.slice(0, 6).map(item => (
              <div
                key={`${item.category}-${item.geo}-${item.date}`}
                className="flex justify-between"
              >
                <span>{item.geo}</span>
                <span>{item.value.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <style jsx global>{`
        .bb-map-tooltip {
          background: #0f172a;
          color: #f8fafc;
          border: none;
          border-radius: 6px;
          padding: 6px 8px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
          font-size: 11px;
        }
        .bb-map-tooltip:before {
          border-top-color: #0f172a;
        }
      `}</style>
    </div>
  );
}

export default GeoMapWidget;
