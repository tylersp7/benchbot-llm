import React, { useState, useEffect } from "react";

interface ForecastDataPoint {
  date: string;
  actual?: number;
  forecast: number;
  lower_ci?: number;
  upper_ci?: number;
}

interface DetailedForecastData {
  metric: string;
  projectionPeriod: string;
  confidenceLevel: string;
  trendDirection: "up" | "down" | "stable";
  assumptions: string[];
  chartData: ForecastDataPoint[];
}

// Mock data for Detailed Forecast
const mockDetailedForecastData: DetailedForecastData = {
  metric: "Revenue",
  projectionPeriod: "Next 30 Days",
  confidenceLevel: "85%",
  trendDirection: "up",
  assumptions: [
    "Current ad spend levels are maintained.",
    "Seasonal uplift in Q4 continues.",
    "No major competitor changes.",
  ],
  chartData: [
    {
      date: "2025-11-01",
      actual: 1000,
      forecast: 1000,
      lower_ci: 900,
      upper_ci: 1100,
    },
    {
      date: "2025-11-08",
      actual: 1100,
      forecast: 1150,
      lower_ci: 1050,
      upper_ci: 1250,
    },
    {
      date: "2025-11-15",
      actual: 1200,
      forecast: 1300,
      lower_ci: 1200,
      upper_ci: 1400,
    },
    {
      date: "2025-11-22",
      actual: 1300,
      forecast: 1450,
      lower_ci: 1350,
      upper_ci: 1550,
    },
    {
      date: "2025-11-29",
      actual: 1400,
      forecast: 1600,
      lower_ci: 1500,
      upper_ci: 1700,
    },
    {
      date: "2025-12-06",
      actual: 1500,
      forecast: 1750,
      lower_ci: 1650,
      upper_ci: 1850,
    },
    {
      date: "2025-12-13",
      actual: 1600,
      forecast: 1900,
      lower_ci: 1800,
      upper_ci: 2000,
    },
  ],
};

export const DetailedForecast = () => {
  const [data, setData] = useState<DetailedForecastData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // In a real application, this would fetch data from an API endpoint
    // For now, use mock data after a short delay
    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 500));
        setData(mockDetailedForecastData);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred"
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  const getTrendIcon = (trend: "up" | "down" | "stable") => {
    switch (trend) {
      case "up":
        return "▲";
      case "down":
        return "▼";
      default:
        return "▬";
    }
  };

  if (isLoading)
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <p>Loading Detailed Forecast...</p>
      </div>
    );
  if (error)
    return (
      <div className="rounded-lg bg-white p-6 text-red-500 shadow">
        <p>Error: {error}</p>
      </div>
    );
  if (!data)
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <p>No detailed forecast data available.</p>
      </div>
    );

  return (
    <div className="col-span-1 rounded-lg bg-white p-6 shadow md:col-span-2">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        Detailed Forecast: {data.metric}
      </h2>
      <div className="mb-4">
        <p className="flex items-center text-3xl font-bold text-gray-900">
          {data.projectionPeriod} Projection:{" "}
          <span className="ml-2 text-blue-600">
            {getTrendIcon(data.trendDirection)}
          </span>
        </p>
        <p className="text-sm text-gray-600">
          Confidence Level: {data.confidenceLevel}
        </p>
      </div>

      {/* Placeholder for a more complex chart */}
      <div className="mb-4 flex h-48 w-full items-center justify-center rounded-md bg-gray-100 text-gray-500">
        [Interactive Forecast Chart Here]
      </div>

      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-800">Assumptions:</h3>
        <ul className="list-inside list-disc text-gray-700">
          {data.assumptions.map((assumption, index) => (
            <li key={index}>{assumption}</li>
          ))}
        </ul>
      </div>
    </div>
  );
};
