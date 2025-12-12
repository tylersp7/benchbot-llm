import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";

type Mode = "essentials" | "pro" | "simplified";

type GeoMetric = {
  geoType: string;
  geoCode: string;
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
  resolution,
  geoPrefix,
  defaultMetric = "spend",
}: Props) {
  const [metrics, setMetrics] = useState<GeoMetric[]>([]);
  const [overlays, setOverlays] = useState<PublicOverlay[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(true);
  const [fitKey, setFitKey] = useState(0);
  const [metric, setMetric] = useState(defaultMetric);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (geoType) params.append("geoType", geoType);
        if (category) params.append("category", category);
        if (resolution) params.append("resolution", resolution);
        if (geoPrefix) params.append("geoPrefix", geoPrefix);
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
  }, [geoType, category, resolution, geoPrefix, metric]);

  const drilldownHint = useMemo(
    () =>
      mode === "pro"
        ? "Drill down: national → state → county → ZIP"
        : "Essentials shows a single region view",
    [mode]
  );

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Geo Performance</h3>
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

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && metrics.length === 0 && (
        <div className="rounded border border-dashed border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
          No geo metrics available yet{geoPrefix ? ` for ${geoPrefix}` : ""}. Try another metric or resolution, or upload more data.
        </div>
      )}

      {metrics.length > 0 && (
        <div className="space-y-2">
          <LeafletMap
            metrics={metrics}
            overlays={overlays}
            mode={mode}
            resolution={resolution}
            fitKey={fitKey}
          />
          <div className="flex items-center justify-between text-xs text-gray-600">
            <button
              type="button"
              onClick={() => setLegendOpen(prev => !prev)}
              className="flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 hover:bg-gray-100 transition-colors"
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
                {resolution ?? geoType ?? "state"}
              </span>
            </div>
          </div>
          {legendOpen && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
              <div className="flex items-center gap-3 rounded-full border border-gray-200 bg-white px-4 py-2 shadow-md">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-full bg-blue-500"></span>
                  <span className="font-semibold text-gray-800">{metric} (performance)</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-full bg-orange-500"></span>
                  <span className="font-semibold text-gray-800">Public baseline</span>
                </span>
              </div>
              {overlays.length === 0 && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-700">No baseline data</span>
              )}
            </div>
          )}
        </div>
      )}

      {overlays.length > 0 && (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <h4 className="text-sm font-semibold text-gray-900">Public Baselines ({category})</h4>
          <div className="mt-2 space-y-1 text-xs text-gray-700">
            {overlays.slice(0, 6).map(item => (
              <div key={`${item.category}-${item.geo}-${item.date}`} className="flex justify-between">
                <span>{item.geo}</span>
                <span>
                  {item.value.toFixed(1)}
                  {item.metadata?.unit ? ` ${item.metadata.unit}` : ""}
                </span>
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
