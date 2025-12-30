import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';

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
  totalRevenue: '$120,000',
  totalOrders: '2,500',
  avgOrderValue: '$48.00',
  revenueTrend: [
    { date: '2025-11-01', revenue: 10000, orders: 200 },
    { date: '2025-11-08', revenue: 12000, orders: 250 },
    { date: '2025-11-15', revenue: 11000, orders: 220 },
    { date: '2025-11-22', revenue: 13000, orders: 280 },
    { date: '2025-11-29', revenue: 15000, orders: 300 },
  ],
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    await authenticateApiRequest(req);
    // In a real implementation, fetch Shopify/WooCommerce data from DB
    res.status(200).json({ ok: true, data: mockEcommerceSalesTrendData });
  } catch (error) {
    console.error('Error fetching e-commerce sales trend data:', error);
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'Internal server error' });
  }
};

export default handler;
