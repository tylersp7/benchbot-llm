import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';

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

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    await authenticateApiRequest(req);
    // In a real implementation, fetch product data from connected e-commerce sources
    res.status(200).json({ ok: true, data: mockProductPerformanceData });
  } catch (error) {
    console.error('Error fetching product performance data:', error);
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'Internal server error' });
  }
};

export default handler;
