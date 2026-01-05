import React, { useState, useEffect } from "react";

interface SalesTrendDataPoint {
  date: string;
  revenue: number;
  orders: number;
}

interface EcommerceSalesTrendData {
  totalRevenue: string;
  totalOrders: string;
  avgOrderValue: string;
  revenueTrend: SalesTrendDataPoint[];
}

// Mock data for E-commerce Sales Trend
const mockEcommerceSalesTrendData: EcommerceSalesTrendData = {
  totalRevenue: "$120,000",
  totalOrders: "2,500",
  avgOrderValue: "$48.00",
  revenueTrend: [
    { date: "2025-11-01", revenue: 10000, orders: 200 },
    { date: "2025-11-08", revenue: 12000, orders: 250 },
    { date: "2025-11-15", revenue: 11000, orders: 220 },
    { date: "2025-11-22", revenue: 13000, orders: 280 },
    { date: "2025-11-29", revenue: 15000, orders: 300 },
  ],
};

export const EcommerceSalesTrend = () => {
  const [data, setData] = useState<EcommerceSalesTrendData | null>(null);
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
        setData(mockEcommerceSalesTrendData);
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

  if (isLoading)
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <p>Loading E-commerce Sales Trend...</p>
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
        <p>No e-commerce sales trend data available.</p>
      </div>
    );

  return (
    <div className="col-span-full rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        E-commerce Sales Trend
      </h2>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <h3 className="text-sm font-medium text-gray-500">Total Revenue</h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.totalRevenue}
          </p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">Total Orders</h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.totalOrders}
          </p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">
            Avg. Order Value
          </h3>
          <p className="text-2xl font-semibold text-gray-900">
            {data.avgOrderValue}
          </p>
        </div>
      </div>
      {/* Placeholder for a trend chart */}
      <div className="flex h-48 w-full items-center justify-center rounded-md bg-gray-100 text-gray-500">
        [Revenue Trend Chart Here]
      </div>
    </div>
  );
};
