import { useEffect, useState } from "react";
import L from "leaflet";

type Mode = "essentials" | "pro" | "simplified";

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
  metadata?: Record<string, unknown>;
  lat?: number;
  lng?: number;
};

type Props = {
  metrics: GeoMetric[];
  overlays: PublicOverlay[];
  mode: Mode;
  resolution?: "state" | "county" | "zip";
  fitKey?: number;
  onDrillDown?: (geoCode: string, geoName?: string) => void;
  canDrill?: boolean;
};

const MAP_ID = "geo-map-widget-map";

// Category-specific overlay colors matching the spec
const OVERLAY_COLORS: Record<
  string,
  { color: string; fillColor: string; emoji: string }
> = {
  income: { color: "#1d4ed8", fillColor: "#93c5fd", emoji: "💰" }, // Blue - wealth
  density: { color: "#7c3aed", fillColor: "#c4b5fd", emoji: "👥" }, // Purple - population
  growth: { color: "#059669", fillColor: "#6ee7b7", emoji: "📈" }, // Green - positive trend
  industry: { color: "#0891b2", fillColor: "#67e8f9", emoji: "🏭" }, // Cyan - business
  unemployment: { color: "#dc2626", fillColor: "#fca5a5", emoji: "📉" }, // Red - negative indicator
  retail: { color: "#ea580c", fillColor: "#fdba74", emoji: "🛒" }, // Orange - commerce
  housing: { color: "#be185d", fillColor: "#f9a8d4", emoji: "🏠" }, // Pink - real estate
  default: { color: "#ea580c", fillColor: "#fdba74", emoji: "📊" }, // Orange fallback
};

// Get overlay styling based on category
function getOverlayStyle(category: string): {
  color: string;
  fillColor: string;
  emoji: string;
} {
  const key = category?.toLowerCase().replace(/[^a-z]/g, "");
  // Default is always defined in OVERLAY_COLORS
  return OVERLAY_COLORS[key] ?? OVERLAY_COLORS["default"]!;
}

export default function GeoMapWidgetMap({
  metrics,
  overlays,
  mode,
  resolution,
  fitKey,
  onDrillDown,
  canDrill = false,
}: Props) {
  const [centroids, setCentroids] = useState<
    Record<string, { lat: number; lng: number }>
  >({});

  useEffect(() => {
    const countyUrl =
      process.env.NEXT_PUBLIC_COUNTY_GEOJSON_URL ??
      "https://raw.githubusercontent.com/plotly/datasets/master/geojson-counties-fips.json";
    const zipCsvUrl =
      process.env.NEXT_PUBLIC_ZIP_CENTROIDS_CSV_URL ??
      "https://raw.githubusercontent.com/OpenDataDE/State-zip-code-GeoJSON/master/us_zips.csv";

    const loadCentroids = async () => {
      try {
        const map: Record<string, { lat: number; lng: number }> = {};

        // Counties
        const countyRes = await fetch(countyUrl);
        if (countyRes.ok) {
          const data = await countyRes.json();
          (data.features ?? []).forEach(
            (feat: {
              properties?: Record<string, unknown>;
              id?: string;
              geometry?: unknown;
            }) => {
              const code =
                feat?.properties?.GEOID ?? feat?.properties?.zip ?? feat?.id;
              if (!code) return;
              const centroid = computeCentroid(
                feat.geometry as { coordinates?: unknown }
              );
              if (centroid) {
                map[String(code)] = centroid;
              }
            }
          );
        }

        // ZIP centroids CSV: expect columns Zipcode,Latitude,Longitude
        const zipRes = await fetch(zipCsvUrl);
        if (zipRes.ok) {
          const csv = await zipRes.text();
          const rows = csv.split(/\r?\n/).slice(1);
          rows.forEach(row => {
            const cols = row.split(",");
            if (cols.length < 3) return;
            const zip = cols[0]?.trim();
            const lat = Number(cols[1]);
            const lng = Number(cols[2]);
            if (zip && Number.isFinite(lat) && Number.isFinite(lng)) {
              map[zip.padStart(5, "0")] = { lat, lng };
            }
          });
        }

        setCentroids(map);
      } catch {
        // ignore
      }
    };
    void loadCentroids();
  }, []);

  useEffect(() => {
    // Cast to any for tap/tapTolerance which are valid Leaflet options but not in types
    const mapOptions = {
      zoomControl: mode === "pro",
      scrollWheelZoom: mode === "pro",
      doubleClickZoom: mode === "pro",
      dragging: mode === "pro",
      touchZoom: mode === "pro",
      boxZoom: mode === "pro",
      keyboard: mode === "pro",
      // Mobile-friendly touch handling
      tap: true,
      tapTolerance: 15, // Larger touch tolerance for mobile
    } as L.MapOptions;
    const map = L.map(MAP_ID, mapOptions).setView([37.8, -96], 4);

    // Enable two-finger touch gestures on mobile for Pro mode
    if (mode === "pro" && "ontouchstart" in window) {
      map.getContainer().classList.add("leaflet-touch");
    }

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 12,
      minZoom: 2,
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);

    const bounds: L.LatLngExpression[] = [];

    const maxValue = Math.max(...metrics.map(m => m.value || 0), 1);
    const baseRadius =
      resolution === "state"
        ? 12000
        : resolution === "county"
          ? 7000
          : resolution === "zip"
            ? 3000
            : 8000;

    metrics.slice(0, 50).forEach(point => {
      const centroid = centroids[point.geoCode];
      const lat = point.lat ?? centroid?.lat ?? 37 + Math.random() * 5;
      const lng = point.lng ?? centroid?.lng ?? -96 + Math.random() * 5;
      const scale = Math.max(point.value, 0) / maxValue;
      const radius = Math.max(baseRadius * (0.4 + 0.6 * scale), 500);
      const circle = L.circle([lat, lng], {
        color: canDrill ? "#1d4ed8" : "#2563eb",
        fillColor: canDrill ? "#60a5fa" : "#93c5fd",
        fillOpacity: 0.55,
        radius,
        interactive: true,
      }).addTo(map);
      bounds.push([lat, lng]);

      // Add drill-down click handler in pro mode
      if (canDrill && onDrillDown) {
        circle.on("click", () => {
          onDrillDown(point.geoCode, point.geoName);
        });
        circle.getElement()?.classList.add("cursor-pointer");
      }

      const displayName = point.geoName || point.geoCode;
      const drillHint = canDrill
        ? "<br/><em class='text-blue-600'>Click to drill down</em>"
        : "";
      circle.bindPopup(
        `<strong>${point.geoType.toUpperCase()} ${displayName}</strong><br/>${point.metric}: ${point.value.toFixed(
          1
        )}<br/><em>${point.date}</em>${drillHint}`
      );
      circle.bindTooltip(
        `${point.geoType.toUpperCase()} ${displayName}: ${point.metric} ${point.value.toFixed(1)}${canDrill ? " (click to drill)" : ""}`,
        { direction: "top", sticky: true, className: "bb-map-tooltip" }
      );
    });

    overlays
      .filter(overlay => {
        if (!resolution) return true;
        if (resolution === "state") return (overlay.geo ?? "").length === 2;
        if (resolution === "county") return /^\d{5}$/.test(overlay.geo ?? "");
        if (resolution === "zip") return /^\d{5}$/.test(overlay.geo ?? "");
        return true;
      })
      .slice(0, 20)
      .forEach(overlay => {
        const centroid = centroids[overlay.geo];
        const lat = overlay.lat ?? centroid?.lat ?? 36 + Math.random() * 4;
        const lng = overlay.lng ?? centroid?.lng ?? -94 + Math.random() * 4;

        // Get category-specific styling
        const style = getOverlayStyle(overlay.category);

        const marker = L.circleMarker([lat, lng], {
          radius: 7,
          color: style.color,
          fillColor: style.fillColor,
          fillOpacity: 0.8,
          weight: 2,
        }).addTo(map);
        bounds.push([lat, lng]);

        const unit = overlay.metadata?.unit ? ` ${overlay.metadata.unit}` : "";
        const source = overlay.metadata?.source
          ? ` (${overlay.metadata.source})`
          : "";

        // Enhanced popup with category emoji
        marker.bindPopup(
          `<div style="text-align: center;">
            <span style="font-size: 1.5em;">${style.emoji}</span>
            <strong style="display: block; margin-top: 4px;">${overlay.category}</strong>
            <span style="color: #666;">${overlay.geo}</span>
            <div style="font-size: 1.2em; font-weight: bold; margin-top: 4px;">${overlay.value.toFixed(1)}${unit}</div>
            ${source ? `<small style="color: #888;">${source}</small>` : ""}
          </div>`
        );

        marker.bindTooltip(
          `${style.emoji} ${overlay.category}: ${overlay.geo} (${overlay.value.toFixed(1)}${unit})`,
          { direction: "top", sticky: true, className: "bb-map-tooltip" }
        );
      });

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [20, 20] });
    }

    return () => {
      map.remove();
    };
  }, [
    metrics,
    overlays,
    mode,
    centroids,
    resolution,
    fitKey,
    onDrillDown,
    canDrill,
  ]);

  return (
    <div id={MAP_ID} className="h-64 w-full rounded border border-gray-200" />
  );
}

function computeCentroid(
  geometry: { coordinates?: unknown } | null | undefined
): { lat: number; lng: number } | null {
  const coords = geometry?.coordinates;
  if (!coords || !Array.isArray(coords)) return null;
  const flatten = (arr: unknown[]): number[][] =>
    arr.length > 0 &&
    Array.isArray(arr[0]) &&
    typeof (arr[0] as unknown[])[0] === "number"
      ? (arr as number[][])
      : arr.flatMap(child => (Array.isArray(child) ? flatten(child) : []));

  const points = flatten(coords).filter(
    pt => Array.isArray(pt) && pt.length >= 2
  ) as number[][];
  if (points.length === 0) return null;
  const sum = points.reduce(
    (acc, [lng, lat]) => ({ lat: acc.lat + lat, lng: acc.lng + lng }),
    { lat: 0, lng: 0 }
  );
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}
