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

    metrics.slice(0, 50).forEach(point => {
      const lat = 37 + Math.random(); // Placeholder until we map geoCode → lat/lon
      const lng = -96 + Math.random();
      const circle = L.circle([lat, lng], {
        color: "#2563eb",
        fillColor: "#93c5fd",
        fillOpacity: 0.5,
        radius: Math.max(point.value, 1) * 1000,
      }).addTo(map);
      circle.bindPopup(
        `<strong>${point.geoType.toUpperCase()} ${point.geoCode}</strong><br/>${point.metric}: ${point.value.toFixed(
          1
        )}<br/>${point.date}`
      );
    });

    overlays.slice(0, 20).forEach(overlay => {
      const lat = 36 + Math.random(); // Placeholder until real geo coords
      const lng = -94 + Math.random();
      const marker = L.circleMarker([lat, lng], {
        radius: 5,
        color: "#f97316",
        fillColor: "#fdba74",
        fillOpacity: 0.8,
      }).addTo(map);
      marker.bindPopup(
        `<strong>${overlay.category}</strong><br/>${overlay.geo}: ${overlay.value.toFixed(1)}`
      );
    });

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
