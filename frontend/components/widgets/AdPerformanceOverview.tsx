import React, { useState, useEffect } from "react";

interface AdPerformanceData {
  totalSpend: string;
  totalClicks: string;
  totalConversions: string;
  cpc: string;
  cpa: string;
  ctr: string;
  conversionRate: string;
  spendChange: { value: string; trend: "up" | "down" | "flat" };
  conversionsChange: { value: string; trend: "up" | "down" | "flat" };
}

// Mock data for Ad Performance Overview
const mockAdPerformanceData: AdPerformanceData = {
  totalSpend: "$15,000",
  totalClicks: "250,000",
  totalConversions: "5,000",
  cpc: "$0.60",
  cpa: "$3.00",
  ctr: "2.5%",
  conversionRate: "2.0%",
  spendChange: { value: "+10%", trend: "up" },
  conversionsChange: { value: "+15%", trend: "up" },
};

export const AdPerformanceOverview = () => {
  const [data, setData] = useState<AdPerformanceData | null>(null);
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
        setData(mockAdPerformanceData);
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
        <p>Loading Ad Performance...</p>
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
        <p>No ad performance data available.</p>
      </div>
    );

  return (
    <div className="col-span-1 rounded-lg bg-white p-6 shadow md:col-span-2 lg:col-span-3">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        Ad Performance Overview
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <h3 className="text-sm font-medium text-gray-500">Total Spend</h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.totalSpend}
          </p>
          <p className={`text-sm ${getTrendColor(data.spendChange.trend)}`}>
            {data.spendChange.value} vs last period
          </p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">Total Clicks</h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.totalClicks}
          </p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">
            Total Conversions
          </h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.totalConversions}
          </p>
          <p
            className={`text-sm ${getTrendColor(data.conversionsChange.trend)}`}
          >
            {data.conversionsChange.value} vs last period
          </p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">
            Cost/Conversion (CPA)
          </h3>
          <p className="text-2xl font-semibold text-gray-900">{data.cpa}</p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">
            Cost/Click (CPC)
          </h3>
          <p className="text-2xl font-semibold text-gray-900">{data.cpc}</p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">
            Click-Through Rate (CTR)
          </h3>
          <p className="text-2xl font-semibold text-gray-900">{data.ctr}</p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">
            Conversion Rate (CVR)
          </h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.conversionRate}
          </p>
        </div>
      </div>
    </div>
  );
};
