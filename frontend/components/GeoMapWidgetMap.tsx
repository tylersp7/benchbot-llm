import { useEffect } from "react";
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
};

const MAP_ID = "geo-map-widget-map";

export default function GeoMapWidgetMap({ metrics, overlays, mode }: Props) {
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

    metrics.slice(0, 50).forEach(point => {
      const lat = point.lat ?? 37 + Math.random() * 5;
      const lng = point.lng ?? -96 + Math.random() * 5;
      const circle = L.circle([lat, lng], {
        color: "#2563eb",
        fillColor: "#93c5fd",
        fillOpacity: 0.5,
        radius: Math.max(point.value, 1) * 1000,
      }).addTo(map);
      bounds.push([lat, lng]);
      circle.bindPopup(
        `<strong>${point.geoType.toUpperCase()} ${point.geoCode}</strong><br/>${point.metric}: ${point.value.toFixed(
          1
        )}<br/>${point.date}`
      );
    });

    overlays.slice(0, 20).forEach(overlay => {
      const lat = overlay.lat ?? 36 + Math.random() * 4;
      const lng = overlay.lng ?? -94 + Math.random() * 4;
      const marker = L.circleMarker([lat, lng], {
        radius: 5,
        color: "#f97316",
        fillColor: "#fdba74",
        fillOpacity: 0.8,
      }).addTo(map);
      bounds.push([lat, lng]);
      marker.bindPopup(
        `<strong>${overlay.category}</strong><br/>${overlay.geo}: ${overlay.value.toFixed(1)}`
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
  }, [metrics, overlays, mode]);

  return <div id={MAP_ID} className="h-64 w-full rounded border border-gray-200" />;
}
