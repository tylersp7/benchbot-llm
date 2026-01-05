import React from "react";
import dynamic from "next/dynamic";

// Dynamically import GeoMapWidget to avoid SSR issues with Leaflet
const GeoMapWidget = dynamic(
  () => import("@/components/GeoMapWidget").then(mod => mod.GeoMapWidget),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-96 items-center justify-center rounded-lg bg-white p-6 shadow">
        <div className="text-gray-500">Loading map...</div>
      </div>
    ),
  }
);

interface GeographicMapProps {
  mode?: "essentials" | "pro" | "simplified";
  geoType?: string;
  category?: string;
  resolution?: "state" | "county" | "zip";
  geoPrefix?: string;
  defaultMetric?: string;
}

export const GeographicMap = ({
  mode = "essentials",
  geoType,
  category,
  resolution = "state",
  geoPrefix,
  defaultMetric = "spend",
}: GeographicMapProps) => {
  return (
    <GeoMapWidget
      mode={mode}
      geoType={geoType}
      category={category}
      resolution={resolution}
      geoPrefix={geoPrefix}
      defaultMetric={defaultMetric}
    />
  );
};
