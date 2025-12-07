import { useEffect, useState } from "react";

type Mode = "essentials" | "pro" | "simplified";

type GeoMetric = {
  geoType: string;
  geoCode: string;
  metric: string;
  value: number;
  date: string;
};

type PublicOverlay = {
  geo: string;
  category: string;
  value: number;
  date: string;
};

type Props = {
  mode: Mode;
  geoType?: string;
  category?: string;
};

export function GeoMapWidget({ mode, geoType, category }: Props) {
  const [metrics, setMetrics] = useState<GeoMetric[]>([]);
  const [overlays, setOverlays] = useState<PublicOverlay[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (geoType) params.append("geoType", geoType);
        if (category) params.append("category", category);
        const res = await fetch(`/api/geo/metrics?${params.toString()}`);
        if (!res.ok) {
          setError("Failed to load geo metrics");
          setLoading(false);
          return;
        }
        const data = await res.json();
        setMetrics(data.geoMetrics ?? []);
        setOverlays(data.overlays ?? []);
      } catch (_err) {
        setError("Failed to load geo metrics");
      } finally {
        setLoading(false);
      }
    };
    void fetchData();
  }, [geoType, category]);

  const drilldownHint =
    mode === "pro"
      ? "Drill down: national → state → county → ZIP"
      : "Essentials shows a single region view";

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Geo Performance</h3>
          <p className="text-xs text-gray-600">{drilldownHint}</p>
        </div>
        {loading && (
          <span className="text-xs text-gray-500">Loading...</span>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && metrics.length === 0 && (
        <p className="text-sm text-gray-600">No geo metrics available yet.</p>
      )}

      {metrics.length > 0 && (
        <div className="space-y-2">
          {metrics.slice(0, 8).map(item => (
            <div
              key={`${item.geoType}-${item.geoCode}-${item.metric}-${item.date}`}
              className="rounded border border-gray-100 bg-gray-50 p-2 text-sm"
            >
              <div className="flex justify-between">
                <span className="font-medium">
                  {item.geoType.toUpperCase()} {item.geoCode}
                </span>
                <span className="text-gray-700">{item.metric}: {item.value.toFixed(1)}</span>
              </div>
              <div className="text-xs text-gray-600">As of {item.date}</div>
            </div>
          ))}
        </div>
      )}

      {overlays.length > 0 && (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <h4 className="text-sm font-semibold text-gray-900">Public Baselines ({category})</h4>
          <div className="mt-2 space-y-1 text-xs text-gray-700">
            {overlays.slice(0, 6).map(item => (
              <div key={`${item.category}-${item.geo}-${item.date}`} className="flex justify-between">
                <span>{item.geo}</span>
                <span>{item.value.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
