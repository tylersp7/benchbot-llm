import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';

interface TrafficMetric {
  label: string;
  value: string;
  change: string;
  trend: 'up' | 'down' | 'flat';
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
  totalSessions: { label: 'Total Sessions', value: '150,000', change: '+12%', trend: 'up' },
  totalUsers: { label: 'Total Users', value: '100,000', change: '+8%', trend: 'up' },
  bounceRate: { label: 'Bounce Rate', value: '35%', change: '-5%', trend: 'down' },
  avgSessionDuration: { label: 'Avg. Session Duration', value: '00:02:30', change: '+7%', trend: 'up' },
  topPages: [
    { path: '/', views: '50,000' },
    { path: '/products', views: '30,000' },
    { path: '/blog/post-1', views: '15,000' },
  ],
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    await authenticateApiRequest(req);
    // In a real implementation, fetch GA4 data from DB
    res.status(200).json({ ok: true, data: mockWebsiteTrafficData });
  } catch (error) {
    console.error('Error fetching website traffic data:', error);
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'Internal server error' });
  }
};

export default handler;
