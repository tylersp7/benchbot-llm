import React, { useState, useEffect } from "react";

interface ChannelPerformance {
  channel: string;
  spend: string;
  clicks: string;
  conversions: string;
  cpa: string;
  roi: string;
}

// Mock data for Ad Performance by Channel
const mockAdPerformanceByChannelData: ChannelPerformance[] = [
  {
    channel: "Google Ads",
    spend: "$8,000",
    clicks: "150,000",
    conversions: "3,000",
    cpa: "$2.67",
    roi: "+250%",
  },
  {
    channel: "Meta Ads",
    spend: "$5,000",
    clicks: "80,000",
    conversions: "1,800",
    cpa: "$2.78",
    roi: "+220%",
  },
  {
    channel: "LinkedIn Ads",
    spend: "$2,000",
    clicks: "20,000",
    conversions: "200",
    cpa: "$10.00",
    roi: "+150%",
  },
];

export const AdPerformanceByChannel = () => {
  const [data, setData] = useState<ChannelPerformance[] | null>(null);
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
        setData(mockAdPerformanceByChannelData);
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
        <p>Loading Ad Performance by Channel...</p>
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
        <p>No ad performance by channel data available.</p>
      </div>
    );

  return (
    <div className="col-span-1 rounded-lg bg-white p-6 shadow md:col-span-2 lg:col-span-3">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        Ad Performance by Channel
      </h2>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Channel
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Spend
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Clicks
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Conversions
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                CPA
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                ROI
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {data.map((channel, index) => (
              <tr key={index}>
                <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                  {channel.channel}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {channel.spend}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {channel.clicks}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {channel.conversions}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {channel.cpa}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {channel.roi}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
