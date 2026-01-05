import React, { useState, useEffect } from "react";

interface TrafficMetric {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down" | "flat";
}

interface WebsiteTrafficData {
  totalSessions: TrafficMetric;
  totalUsers: TrafficMetric;
  bounceRate: TrafficMetric;
  avgSessionDuration: TrafficMetric;
  topPages: Array<{ path: string; views: string }>;
}

// Mock data for Website Traffic Summary
const mockWebsiteTrafficData: WebsiteTrafficData = {
  totalSessions: {
    label: "Total Sessions",
    value: "150,000",
    change: "+12%",
    trend: "up",
  },
  totalUsers: {
    label: "Total Users",
    value: "100,000",
    change: "+8%",
    trend: "up",
  },
  bounceRate: {
    label: "Bounce Rate",
    value: "35%",
    change: "-5%",
    trend: "down",
  },
  avgSessionDuration: {
    label: "Avg. Session Duration",
    value: "00:02:30",
    change: "+7%",
    trend: "up",
  },
  topPages: [
    { path: "/", views: "50,000" },
    { path: "/products", views: "30,000" },
    { path: "/blog/post-1", views: "15,000" },
  ],
};

export const WebsiteTrafficSummary = () => {
  const [data, setData] = useState<WebsiteTrafficData | null>(null);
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
        setData(mockWebsiteTrafficData);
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

  const getTrendColor = (trend: "up" | "down" | "flat") => {
    switch (trend) {
      case "up":
        return "text-green-600";
      case "down":
        return "text-red-600";
      default:
        return "text-gray-600";
    }
  };

  if (isLoading)
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <p>Loading Website Traffic...</p>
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
        <p>No website traffic data available.</p>
      </div>
    );

  return (
    <div className="col-span-1 rounded-lg bg-white p-6 shadow md:col-span-2">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        Website Traffic Summary
      </h2>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          data.totalSessions,
          data.totalUsers,
          data.bounceRate,
          data.avgSessionDuration,
        ].map((metric, index) => (
          <div key={index}>
            <h3 className="text-sm font-medium text-gray-500">
              {metric.label}
            </h3>
            <p className="text-2xl font-semibold text-gray-900">
              {metric.value}
            </p>
            <p className={`text-sm ${getTrendColor(metric.trend)}`}>
              {metric.change} vs last period
            </p>
          </div>
        ))}
      </div>
      <div>
        <h3 className="mb-2 text-lg font-semibold text-gray-800">Top Pages</h3>
        <ul className="divide-y divide-gray-200">
          {data.topPages.map((page, index) => (
            <li key={index} className="flex items-center justify-between py-2">
              <p className="text-sm text-gray-700">{page.path}</p>
              <p className="text-sm font-medium text-gray-900">{page.views}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
