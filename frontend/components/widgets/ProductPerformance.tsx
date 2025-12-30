import React, { useState, useEffect } from 'react';

interface ProductData {
  id: string;
  name: string;
  revenue: string;
  unitsSold: string;
  conversionRate: string;
}

// Mock data for Product Performance
const mockProductPerformanceData: ProductData[] = [
  { id: 'prod_001', name: 'Product A', revenue: '$25,000', unitsSold: '500', conversionRate: '3.2%' },
  { id: 'prod_002', name: 'Product B', revenue: '$18,000', unitsSold: '400', conversionRate: '2.8%' },
  { id: 'prod_003', name: 'Product C', revenue: '$12,000', unitsSold: '300', conversionRate: '3.5%' },
  { id: 'prod_004', name: 'Product D', revenue: '$8,000', unitsSold: '200', conversionRate: '2.1%' },
];

export const ProductPerformance = () => {
  const [data, setData] = useState<ProductData[] | null>(null);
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
        setData(mockProductPerformanceData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  if (isLoading) return <div className="bg-white p-6 rounded-lg shadow"><p>Loading Product Performance...</p></div>;
  if (error) return <div className="bg-white p-6 rounded-lg shadow text-red-500"><p>Error: {error}</p></div>;
  if (!data) return <div className="bg-white p-6 rounded-lg shadow"><p>No product performance data available.</p></div>;

  return (
    <div className="bg-white p-6 rounded-lg shadow col-span-1 md:col-span-2">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Product Performance</h2>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product Name</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Revenue</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Units Sold</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Conversion Rate</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {data.map((product) => (
              <tr key={product.id}>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{product.name}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.revenue}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.unitsSold}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.conversionRate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
