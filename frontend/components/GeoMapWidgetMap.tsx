import { useEffect, useState } from "react";
import L from "leaflet";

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
  lat?: number;
  lng?: number;
};

type Props = {
  metrics: GeoMetric[];
  overlays: PublicOverlay[];
  mode: Mode;
  resolution?: "state" | "county" | "zip";
};

const MAP_ID = "geo-map-widget-map";

export default function GeoMapWidgetMap({ metrics, overlays, mode, resolution }: Props) {
  const [centroids, setCentroids] = useState<Record<string, { lat: number; lng: number }>>({});

  useEffect(() => {
    const countyUrl =
      process.env.NEXT_PUBLIC_COUNTY_GEOJSON_URL ??
      "https://opendata.dc.gov/api/download/v1/items/5637d4bb43a34668b19fe630120d2b70/geojson?layers=4";
    const zipCsvUrl =
      process.env.NEXT_PUBLIC_ZIP_CENTROIDS_CSV_URL ??
      "https://stg-arcgisazurecdataprod.az.arcgis.com/exportfiles-1890-12708/ZIP_Code_Population_Weighted_Centroids_-8037460774014549482.csv?sv=2025-05-05&st=2025-12-07T10%3A30%3A00Z&se=2025-12-07T11%3A35%3A00Z&sr=c&sp=r&sig=OEgWGrwitSKZDW87v7nnzf7xHuKURiFlDGBhkYtDuw4%3D";

    const loadCentroids = async () => {
      try {
        const map: Record<string, { lat: number; lng: number }> = {};

        // Counties
        const countyRes = await fetch(countyUrl);
        if (countyRes.ok) {
          const data = await countyRes.json();
          (data.features ?? []).forEach((feat: any) => {
            const code = feat?.properties?.GEOID ?? feat?.properties?.zip ?? feat?.id;
            if (!code) return;
            const centroid = computeCentroid(feat.geometry);
            if (centroid) {
              map[String(code)] = centroid;
            }
          });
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
    const map = L.map(MAP_ID, {
      zoomControl: true,
      scrollWheelZoom: false,
    }).setView([37.8, -96], 4);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 12,
      minZoom: 2,
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);

    const bounds: L.LatLngExpression[] = [];

    const radiusScale =
      resolution === "state" ? 12000 : resolution === "county" ? 7000 : resolution === "zip" ? 3000 : 8000;

    metrics.slice(0, 50).forEach(point => {
      const centroid = centroids[point.geoCode];
      const lat = point.lat ?? centroid?.lat ?? 37 + Math.random() * 5;
      const lng = point.lng ?? centroid?.lng ?? -96 + Math.random() * 5;
      const circle = L.circle([lat, lng], {
        color: "#2563eb",
        fillColor: "#93c5fd",
        fillOpacity: 0.55,
        radius: Math.max(point.value, 1) * radiusScale,
      }).addTo(map);
      bounds.push([lat, lng]);
      circle.bindPopup(
        `<strong>${point.geoType.toUpperCase()} ${point.geoCode}</strong><br/>${point.metric}: ${point.value.toFixed(
          1
        )}<br/>${point.date}`
      );
      circle.bindTooltip(
        `${point.geoType.toUpperCase()} ${point.geoCode}: ${point.metric} ${point.value.toFixed(1)}`,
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
        const marker = L.circleMarker([lat, lng], {
          radius: 6,
          color: "#ea580c",
          fillColor: "#fdba74",
          fillOpacity: 0.85,
        }).addTo(map);
        bounds.push([lat, lng]);
        marker.bindPopup(
          `<strong>${overlay.category}</strong><br/>${overlay.geo}: ${overlay.value.toFixed(1)}`
        );
        marker.bindTooltip(
          `${overlay.category}: ${overlay.geo} (${overlay.value.toFixed(1)})`,
          { direction: "top", sticky: true, className: "bb-map-tooltip" }
        );
      });

    if (bounds.length > 0) {
      map.fitBounds(bounds as L.LatLngExpression[], { padding: [20, 20] });
    }

    if (mode !== "pro") {
      map.dragging.disable();
      map.touchZoom.disable();
      map.scrollWheelZoom.disable();
      map.doubleClickZoom.disable();
      map.boxZoom.disable();
      map.keyboard.disable();
    }

    return () => {
      map.remove();
    };
  }, [metrics, overlays, mode, centroids]);

  return <div id={MAP_ID} className="h-64 w-full rounded border border-gray-200" />;
}

function computeCentroid(geometry: any): { lat: number; lng: number } | null {
  const coords = geometry?.coordinates;
  if (!coords) return null;
  const flatten = (arr: any[]): number[][] =>
    arr.length > 0 && typeof arr[0][0] === "number" ? (arr as number[][]) : arr.flatMap(flatten);

  const points = flatten(coords).filter(pt => Array.isArray(pt) && pt.length >= 2) as number[][];
  if (points.length === 0) return null;
  const sum = points.reduce(
    (acc, [lng, lat]) => ({ lat: acc.lat + lat, lng: acc.lng + lng }),
    { lat: 0, lng: 0 }
  );
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}
